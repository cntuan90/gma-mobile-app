import {onSchedule} from "firebase-functions/v2/scheduler";
import {getFirestore, Timestamp} from "firebase-admin/firestore";
import * as logger from "firebase-functions/logger";

type MemberSettings = {
  pushNotification: boolean;
  upcomingEventReminders: boolean;
};

const DEFAULT_MEMBER_SETTINGS: MemberSettings = {
  pushNotification: true,
  upcomingEventReminders: true,
};

/**
 * @summary Daily scheduler: member 1-day and admin/partner 2/7-day event reminder pushes.
 * @throws {Error} Re-throws when reminder processing fails so the job surfaces in logs.
 * @Returns {import("firebase-functions/v2/scheduler").ScheduleFunction} Runs 06:00 Australia/Sydney.
 */
export const scheduledEventReminders = onSchedule(
  {
    schedule: "every day 06:00",
    timeZone: "Australia/Sydney",
    region: "australia-southeast1",
  },
  async () => {
    const db = getFirestore();
    const now = Timestamp.now();

    const SYDNEY_TZ = "Australia/Sydney";

    /**
     * @summary End-of-day timestamp N calendar days from now (reminder window upper bound).
     * @param days - Days ahead to include in the window.
     * @throws {never} Pure date math does not throw.
     * @Returns {Timestamp} Firestore timestamp at 23:59:59.999 on the target day.
     */
    const cutoff = (days: number): Timestamp => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      d.setHours(23, 59, 59, 999);
      return Timestamp.fromDate(d);
    };

    /**
     * @summary Stable Sydney-local date key used for idempotent message ids.
     * @Returns {string} `YYYYMMDD` in Australia/Sydney timezone.
     */
    const sydneyDateKey = (d = new Date()): string => {
      const iso = d.toLocaleDateString("en-CA", {timeZone: SYDNEY_TZ}); // YYYY-MM-DD
      return iso.replace(/-/g, "");
    };

    /**
     * @summary Ensures a string is safe to use in Firestore document ids.
     */
    const idPart = (v: unknown): string =>
      String(v ?? "")
        .trim()
        .replace(/[^\w.-]+/g, "_")
        .slice(0, 160);

    const chunk = <T,>(arr: T[], size: number): T[][] => {
      const out: T[][] = [];
      for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
      return out;
    };

    /**
     * @summary Whether an admin/partner reminder was already sent (new or legacy field).
     * @param data - Event document fields.
     * @param kind - Reminder window variant.
     * @throws {never} Pure check does not throw.
     * @Returns {boolean} True if the reminder should be skipped.
     */
    function isAdminPartnerReminderSent(
      data: Record<string, unknown>,
      kind: "7days" | "2days",
    ): boolean {
      if (kind === "7days") {
        return !!(data.reminder7daySent || data.reminder5daySent);
      }
      return !!(data.reminder2daySent || data.reminder3daySent);
    }

    async function isAdminReminderEnabled(
      adminId: string,
      kind: "7days" | "2days",
    ): Promise<boolean> {
      const snap = await db.collection("users").doc(adminId).get();
      if (!snap.exists) return true;
      const data = snap.data() ?? {};
      const prefs = (data.adminNotificationPreferences ?? {}) as Record<string, unknown>;
      if (kind === "7days") {
        const v = prefs.eventReminder7Days ?? prefs.eventReminder5Days;
        return v === undefined ? true : v !== false;
      }
      const v = prefs.eventReminder2Days ?? prefs.eventReminder3Days;
      return v === undefined ? true : v !== false;
    }

    async function isPartnerReminderEnabled(
      partnerId: string,
      kind: "7days" | "2days",
    ): Promise<boolean> {
      const snap = await db.collection("users").doc(partnerId).get();
      if (!snap.exists) return true;
      const data = snap.data() ?? {};
      const prefs = (data.notificationPreferences ?? {}) as Record<string, unknown>;
      if (kind === "7days") {
        const v = prefs.eventReminder7Days ?? prefs.eventReminder5Days;
        return v === undefined ? true : v !== false;
      }
      const v = prefs.eventReminder2Days ?? prefs.eventReminder3Days;
      return v === undefined ? true : v !== false;
    }

    function readMemberSettings(raw: unknown): MemberSettings {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return {...DEFAULT_MEMBER_SETTINGS};
      }
      const o = raw as Record<string, unknown>;
      const d = DEFAULT_MEMBER_SETTINGS;
      const bool = (key: keyof MemberSettings, fallback: boolean): boolean =>
        typeof o[key] === "boolean" ? (o[key] as boolean) : fallback;
      return {
        pushNotification: bool("pushNotification", d.pushNotification),
        upcomingEventReminders: bool(
          "upcomingEventReminders",
          d.upcomingEventReminders,
        ),
      };
    }

    async function isMemberDayBeforeReminderEnabled(
      userId: string,
    ): Promise<boolean> {
      const snap = await db.collection("users").doc(userId).get();
      if (!snap.exists) return false;
      const data = snap.data() ?? {};
      if (data.role !== "general") return false;
      const settings = readMemberSettings(data.notificationSettings);
      return settings.pushNotification && settings.upcomingEventReminders;
    }

    function buildAdminInboxBody(
      events: {eventTitle: string; partnerName: string}[],
    ): string {
      return events
        .map((e) => `• "${e.eventTitle}" by ${e.partnerName}`)
        .join("\n");
    }

    function buildAdminPushBody(
      events: {eventTitle: string; partnerName: string}[],
      kind: "7days" | "2days",
    ): string {
      const count = events.length;
      const windowLabel = kind === "7days" ? "in 7 days" : "in 2 days";

      if (count === 1) {
        const e = events[0];
        return `"${e.eventTitle}" by ${e.partnerName} ${windowLabel}. Tap to review.`;
      }

      const first = events[0];
      const more = count - 1;
      return `${count} events ${windowLabel}: "${first.eventTitle}" and ${more} more. Tap to view.`;
    }

    /**
     * @summary Resolves a display name for the partner who submitted an event.
     * @param uid - Partner user id (`events.submittedBy`), if any.
     * @throws {never} Missing users fall back to a default label.
     * @Returns {Promise<string>} Org name, full name, or `"A partner"`.
     */
    async function getPartnerName(uid?: string): Promise<string> {
      if (!uid) return "A partner";
      const snap = await db.collection("users").doc(uid).get();
      if (!snap.exists) return "A partner";
      const data = snap.data() ?? {};
      const org = data.orgName as string | undefined;
      const name =
        `${data.firstName ?? ""} ${data.lastName ?? ""}`.trim();
      return org || name || "A partner";
    }

    /**
     * @summary Enqueues push delivery and mirrors the same payload to each user's inbox.
     * @param payload - Kind, copy, targets, and optional `data` for deep links.
     * @throws {Error} When Firestore batch or queue write fails.
     * @Returns {Promise<void>} Resolves after queue doc and inbox copies are committed.
     */
    async function queueNotification(payload: {
      kind: string;
      title: string;
      body: string;
      inboxBody?: string;
      targetUserIds: string[];
      data?: Record<string, string>;
      messageId?: string;
    }): Promise<void> {
      const targetUserIds = [...new Set(payload.targetUserIds)];
      if (targetUserIds.length === 0) return;

      const createdAt = Timestamp.now();
      const dayKey = sydneyDateKey();
      const inboxText = payload.inboxBody ?? payload.body;
      const messageId =
        payload.messageId ??
        idPart([payload.kind, targetUserIds.join("_"), dayKey].join("_"));

      const queueRef = db.collection("notificationQueue").doc(messageId);
      try {
        await queueRef.create({
          kind: payload.kind,
          title: payload.title,
          body: payload.body,
          targetUserIds,
          data: payload.data ?? {},
          status: "pending",
          createdAt,
        });
      } catch (e) {
        // Idempotency: if already queued, do not fan-out inbox duplicates.
        logger.info("queueNotification skipped (already exists)", {messageId});
        return;
      }

      for (const ids of chunk(targetUserIds, 500)) {
        const batch = db.batch();
        ids.forEach((userId) => {
          const ref = db
            .collection("users")
            .doc(userId)
            .collection("notifications")
            .doc(messageId);
          batch.set(ref, {
            kind: payload.kind,
            title: payload.title,
            body: inboxText,
            data: payload.data ?? {},
            read: false,
            createdAt,
          });
        });
        await batch.commit();
      }
    }

    /**
     * @summary Keeps only user ids whose `users` document has role `general` (members).
     * @param userIds - Candidate recipient ids (e.g. event attendees).
     * @throws {never} Missing user docs are dropped silently.
     * @Returns {Promise<string[]>} Subset eligible for member reminder pushes.
     */
    async function filterToGeneralUsers(userIds: string[]): Promise<string[]> {
      const results = await Promise.all(
        userIds.map(async (uid) => {
          const snap = await db.collection("users").doc(uid).get();
          return snap.exists && snap.data()?.role === "general" ? uid : null;
        }),
      );
      return results.filter((id): id is string => id !== null);
    }

    /**
     * @summary Collects unique member user ids with a booking for the given event.
     * @param eventId - Approved event document id.
     * @throws {Error} When the bookings collection group query fails.
     * @Returns {Promise<string[]>} Distinct parent user ids from matching bookings.
     */
    async function getEventAttendeeIds(eventId: string): Promise<string[]> {
      const snap = await db
        .collectionGroup("bookings")
        .where("eventId", "==", eventId)
        .get();
      const ids = snap.docs
        .map((d) => d.ref.parent.parent?.id)
        .filter((id): id is string => !!id);
      return [...new Set(ids)];
    }

    /**
     * @summary Loads all admin user document ids for partner-window digest pushes.
     * @throws {Error} When the users role query fails.
     * @Returns {Promise<string[]>} Admin uid list (may be empty).
     */
    async function getAdminUserIds(): Promise<string[]> {
      const snap = await db
        .collection("users")
        .where("role", "==", "admin")
        .get();
      return snap.docs.map((d) => d.id);
    }

    /**
     * @summary Queues member day-before event reminders and marks events as reminded.
     * @throws {Error} When event queries or batch updates fail.
     * @Returns {Promise<void>} Resolves after notifications are queued and flags set.
     */
    async function processUserWindow(kind: "1day") {
      const sentField = "userReminder1daySent";
      const notifyKind = "event_reminder_1day";
      const title = "See you tomorrow!";

      let q = db
        .collection("events")
        .where("eventApprovalStatus", "==", "approved");

      q =
        q
          .where("dateTime", ">=", now)
          .where("dateTime", "<=", cutoff(1));

      const snap = await q.get();

      const unsent = snap.docs.filter((d) => !d.data()[sentField]);
      if (unsent.length === 0) return;

      await Promise.all(
        unsent.map(async (d) => {
          const eventId = d.id;
          const eventTitle = d.data().title as string;
          const attendeeIds = await getEventAttendeeIds(eventId);
          const generalIds = await filterToGeneralUsers(attendeeIds);

          const enabledIds: string[] = [];
          await Promise.all(
            generalIds.map(async (uid) => {
              if (await isMemberDayBeforeReminderEnabled(uid)) {
                enabledIds.push(uid);
              }
            }),
          );

          if (enabledIds.length === 0) return;

          await Promise.all(
            enabledIds.map((uid) =>
              queueNotification({
                kind: notifyKind,
                title,
                body:
                  `"${eventTitle}" is tomorrow. Don't forget — we can't wait to see you!`,
                targetUserIds: [uid],
                data: {eventId},
                messageId: idPart(
                  ["member", uid, eventId, notifyKind, sydneyDateKey()].join("_"),
                ),
              }),
            ),
          );
        }),
      );

      for (const docs of chunk(unsent, 500)) {
        const batch = db.batch();
        docs.forEach((d) => batch.update(d.ref, {[sentField]: true}));
        await batch.commit();
      }
    }

    /**
     * @summary Queues admin digest and per-partner 2- or 7-day event reminders.
     * @param kind - Window variant (`7days` between 2–7 days out, `2days` within 2 days).
     * @throws {Error} When event queries or batch updates fail.
     * @Returns {Promise<void>} Resolves after notifications are queued and sent flags set.
     */
    async function processAdminPartnerWindow(kind: "7days" | "2days") {
      const sentField =
        kind === "7days" ? "reminder7daySent" : "reminder2daySent";
      const lowerBound = kind === "7days" ? cutoff(2) : now;
      const upperBound = kind === "7days" ? cutoff(7) : cutoff(2);

      let q = db
        .collection("events")
        .where("eventApprovalStatus", "==", "approved")
        .where("dateTime", "<=", upperBound);

      q =
        kind === "7days"
          ? q.where("dateTime", ">", lowerBound)
          : q.where("dateTime", ">=", lowerBound);

      const snap = await q.get();
      const unsent = snap.docs.filter(
        (d) => !isAdminPartnerReminderSent(d.data(), kind),
      );
      if (unsent.length === 0) return;

      const events = await Promise.all(
        unsent.map(async (d) => {
          const data = d.data();
          return {
            eventId: d.id,
            eventTitle: data.title as string,
            partnerName: await getPartnerName(data.submittedBy as string),
            submittedBy: data.submittedBy as string | undefined,
          };
        }),
      );

      const adminIds = await getAdminUserIds();
      const enabledAdminIds = (
        await Promise.all(
          adminIds.map(async (id) => ((await isAdminReminderEnabled(id, kind)) ? id : null)),
        )
      ).filter((id): id is string => id !== null);

      const adminKind =
        kind === "7days" ? "event_reminder_7days" : "event_reminder_2days";
      const adminTitle =
        kind === "7days"
          ? `${events.length} event${events.length > 1 ? "s" : ""} coming up in 7 days`
          : `${events.length} event${events.length > 1 ? "s" : ""} starting in 2 days`;
      const inboxBody = buildAdminInboxBody(events);
      const pushBody = buildAdminPushBody(events, kind);

      if (enabledAdminIds.length > 0) {
        await queueNotification({
          kind: adminKind,
          title: adminTitle,
          body: pushBody,
          inboxBody,
          targetUserIds: enabledAdminIds,
          data: {window: kind},
          messageId: idPart(["admin_digest", kind, sydneyDateKey()].join("_")),
        });
      }

      const partnerKind =
        kind === "7days" ? "event_reminder_7days" : "event_reminder_2days";
      await Promise.all(
        events
          .filter((e) => e.submittedBy)
          .map(async (e) => {
            const partnerId = e.submittedBy!;
            if (!(await isPartnerReminderEnabled(partnerId, kind))) return;
            return queueNotification({
              kind: partnerKind,
              title:
                kind === "7days"
                  ? "Your event is in 7 days"
                  : "Your event starts in 2 days",
              body:
                kind === "7days"
                  ? `"${e.eventTitle}" is coming up in 7 days. Time to make sure everything is in order!`
                  : `"${e.eventTitle}" begins in 2 days. Do a final check — is everything ready?`,
              targetUserIds: [partnerId],
              data: {window: kind, eventId: e.eventId},
              messageId: idPart(
                ["partner", kind, partnerId, e.eventId, sydneyDateKey()].join("_"),
              ),
            });
          }),
      );

      for (const docs of chunk(unsent, 500)) {
        const batch = db.batch();
        docs.forEach((d) => batch.update(d.ref, {[sentField]: true}));
        await batch.commit();
      }
    }

    try {
      await Promise.allSettled([
        processAdminPartnerWindow("7days"),
        processAdminPartnerWindow("2days"),
        processUserWindow("1day"),
      ]);
      logger.info("scheduledEventReminders completed");
    } catch (err) {
      logger.error("scheduledEventReminders failed", err);
      throw err;
    }
  },
);
