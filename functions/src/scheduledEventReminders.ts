import {onSchedule} from "firebase-functions/v2/scheduler";
import {getFirestore, Timestamp} from "firebase-admin/firestore";
import * as logger from "firebase-functions/logger";

/**
 * @summary Daily scheduler: member 1/2-day and admin/partner 2/7-day event reminder pushes.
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
      targetUserIds: string[];
      data?: Record<string, string>;
    }): Promise<void> {
      const targetUserIds = [...new Set(payload.targetUserIds)];
      if (targetUserIds.length === 0) return;

      const createdAt = Timestamp.now();
      await db.collection("notificationQueue").add({
        ...payload,
        targetUserIds,
        status: "pending",
        createdAt,
      });

      const batch = db.batch();
      targetUserIds.forEach((userId) => {
        const ref = db
          .collection("users")
          .doc(userId)
          .collection("notifications")
          .doc();
        batch.set(ref, {
          kind: payload.kind,
          title: payload.title,
          body: payload.body,
          data: payload.data ?? {},
          read: false,
          createdAt,
        });
      });
      await batch.commit();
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
     * @summary Queues member 1- or 2-day event reminders and marks events as reminded.
     * @param kind - `2days`: after the 1-day window through cutoff(2); `1day`: now through cutoff(1).
     * @throws {Error} When event queries or batch updates fail.
     * @Returns {Promise<void>} Resolves after notifications are queued and flags set.
     */
    async function processUserWindow(kind: "2days" | "1day") {
      const sentField =
        kind === "2days" ? "userReminder2daySent" : "userReminder1daySent";
      const notifyKind =
        kind === "2days" ? "event_reminder_2days" : "event_reminder_1day";
      const title =
        kind === "2days" ? "Your event is in 2 days" : "See you tomorrow!";

      let q = db
        .collection("events")
        .where("eventApprovalStatus", "==", "approved");

      q =
        kind === "1day"
          ? q
              .where("dateTime", ">=", now)
              .where("dateTime", "<=", cutoff(1))
          : q
              .where("dateTime", ">", cutoff(1))
              .where("dateTime", "<=", cutoff(2));

      const snap = await q.get();

      const unsent = snap.docs.filter((d) => !d.data()[sentField]);
      if (unsent.length === 0) return;

      await Promise.all(
        unsent.map(async (d) => {
          const eventId = d.id;
          const eventTitle = d.data().title as string;
          const attendeeIds = await getEventAttendeeIds(eventId);
          const generalIds = await filterToGeneralUsers(attendeeIds);
          await Promise.all(
            generalIds.map((uid) =>
              queueNotification({
                kind: notifyKind,
                title,
                body:
                  kind === "2days"
                    ? `"${eventTitle}" is happening in 2 days. We're looking forward to seeing you there!`
                    : `"${eventTitle}" is tomorrow. Don't forget — we can't wait to see you!`,
                targetUserIds: [uid],
                data: {eventId},
              }),
            ),
          );
        }),
      );

      const batch = db.batch();
      unsent.forEach((d) => batch.update(d.ref, {[sentField]: true}));
      await batch.commit();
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
      const adminKind =
        kind === "7days" ? "event_reminder_7days" : "event_reminder_2days";
      const adminTitle =
        kind === "7days"
          ? `${events.length} event${events.length > 1 ? "s" : ""} coming up in 7 days`
          : `${events.length} event${events.length > 1 ? "s" : ""} starting in 2 days`;
      const eventList = events
        .map((e) => `• "${e.eventTitle}" by ${e.partnerName}`)
        .join("\n");

      if (adminIds.length > 0) {
        await queueNotification({
          kind: adminKind,
          title: adminTitle,
          body: eventList,
          targetUserIds: adminIds,
          data: {eventId: events[0].eventId},
        });
      }

      const partnerKind =
        kind === "7days" ? "event_reminder_7days" : "event_reminder_2days";
      await Promise.all(
        events
          .filter((e) => e.submittedBy)
          .map((e) =>
            queueNotification({
              kind: partnerKind,
              title:
                kind === "7days"
                  ? "Your event is in 7 days"
                  : "Your event starts in 2 days",
              body:
                kind === "7days"
                  ? `"${e.eventTitle}" is coming up in 7 days. Time to make sure everything is in order!`
                  : `"${e.eventTitle}" begins in 2 days. Do a final check — is everything ready?`,
              targetUserIds: [e.submittedBy!],
              data: {eventId: e.eventId},
            }),
          ),
      );

      const batch = db.batch();
      unsent.forEach((d) => batch.update(d.ref, {[sentField]: true}));
      await batch.commit();
    }

    try {
      await Promise.allSettled([
        processAdminPartnerWindow("7days"),
        processAdminPartnerWindow("2days"),
        processUserWindow("2days"),
        processUserWindow("1day"),
      ]);
      logger.info("scheduledEventReminders completed");
    } catch (err) {
      logger.error("scheduledEventReminders failed", err);
      throw err;
    }
  },
);
