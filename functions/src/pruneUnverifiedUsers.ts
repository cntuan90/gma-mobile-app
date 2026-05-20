import {getAuth, type UserRecord} from "firebase-admin/auth";
import {getFirestore} from "firebase-admin/firestore";
import * as logger from "firebase-functions/logger";
import {onSchedule} from "firebase-functions/v2/scheduler";

// const EXPIRE_DAYS = 7;
// const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * @summary Lists every Auth user (paginated).
 * @return {Promise<UserRecord[]>} Array of Firebase Auth user records.
 */
async function listAllAuthUsers(): Promise<UserRecord[]> {
  const auth = getAuth();
  const users: UserRecord[] = [];
  let pageToken: string | undefined;

  do {
    const page = await auth.listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);

  return users;
}

/**
 * @summary Helper to delete a collection chunk by chunk.
 * @param {FirebaseFirestore.CollectionReference} collectionRef
 * Target collection.
 * @return {Promise<void>} Resolves when chunk deletion finishes.
 */
async function deleteCollectionRef(
  collectionRef: FirebaseFirestore.CollectionReference
): Promise<void> {
  const db = getFirestore();
  const snapshot = await collectionRef.limit(400).get();

  if (snapshot.size === 0) return;

  const batch = db.batch();
  snapshot.docs.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();

  await deleteCollectionRef(collectionRef);
}

/**
 * @summary Cleans up everything tied to a UID safely.
 * @param {string} uid User's unique ID.
 * @param {string} [email] Optional user email address.
 * @return {Promise<void>} Resolves when the user is purged.
 */
async function completelyDeleteUser(
  uid: string,
  email?: string
): Promise<void> {
  const db = getFirestore();
  const auth = getAuth();
  const subcollectionsToPrune = ["bookings", "bookmarks", "notifications"];
  const userDocRef = db.collection("users").doc(uid);

  logger.info(
    `[PRUNE] Purging data for UID: ${uid} (${email ?? "No Auth Email"})`
  );

  // 1. Clear out subcollections safely
  for (const subName of subcollectionsToPrune) {
    await deleteCollectionRef(userDocRef.collection(subName));
  }

  // 2. Delete the root user document
  await userDocRef.delete();

  // 3. Delete from Auth if they still exist there
  try {
    await auth.deleteUser(uid);
  } catch (error) {
    const authError = error as { code?: string };
    if (authError.code !== "auth/user-not-found") {
      logger.error(`Failed to delete Auth record for ${uid}`, error);
    }
  }
}

/**
 * @summary Main runner that safely cleans unverified users and ghost paths.
 * @return {Promise<{deleted: number}>} Summary count of deleted profiles.
 */
export async function runPruneUnverifiedUsers(): Promise<{ deleted: number }> {
  const db = getFirestore();
  const auth = getAuth();
  // const now = Date.now();
  // const expirationMs = EXPIRE_DAYS * MS_PER_DAY;
  let deletedCount = 0;

  // Track evaluated UIDs to prevent double-processing or accidental wipes
  const activeAuthUids = new Set<string>();
  const purgedUids = new Set<string>();

  // --- PHASE 1: Handle users currently in Firebase Auth ---
  const authUsers = await listAllAuthUsers();
  logger.info(`Phase 1: Scanning ${authUsers.length} Auth users...`);

  for (const user of authUsers) {
    activeAuthUids.add(user.uid);

    // 1. Parse creation time; check if it's completely missing or invalid
    // const rawCreationTime = user.metadata.creationTime;
    // const creationTime = rawCreationTime ?
    //   new Date(rawCreationTime).getTime() :
    //   NaN;

    // 2. Check if creation time is missing OR older than 7 days
    // const isMissingTime = isNaN(creationTime);
    // const isOverSevenDays = !isMissingTime &&
    //     (now - creationTime >= expirationMs);
    // const isExpired = isMissingTime || isOverSevenDays;

    const isPasswordProvider = user.providerData[0]?.providerId === "password";

    // CONDITIONAL SAFETY CHECK
    if (!user.emailVerified && isPasswordProvider) {
      purgedUids.add(user.uid);
      await completelyDeleteUser(user.uid, user.email);
      deletedCount++;
    }
  }

  // --- PHASE 2: Catch Orphaned Subcollections (True Ghost Paths) ---
  logger.info("Phase 2: Scanning subcollections for orphaned data paths...");
  const subcollectionsToScan = ["bookings", "bookmarks", "notifications"];

  for (const subName of subcollectionsToScan) {
    // collectionGroup finds these subcollections anywhere they exist in the DB
    const snapshot = await db.collectionGroup(subName).limit(500).get();

    for (const subDoc of snapshot.docs) {
      // The parent of a subcollection document is the user doc reference
      const userDocRef = subDoc.ref.parent.parent;
      if (!userDocRef) continue;

      const uid = userDocRef.id;

      // Skip if already processed or deleted during Phase 1
      if (activeAuthUids.has(uid) || purgedUids.has(uid)) continue;

      // Double check if the parent document actually exists in the database
      const userDocSnap = await userDocRef.get();

      if (!userDocSnap.exists) {
        // If parent data document doesn't exist, check if Auth profile exists
        let hasAuth = true;
        try {
          await auth.getUser(uid);
        } catch (error: any) {
          if (error.code === "auth/user-not-found") {
            hasAuth = false;
          }
        }

        // If it has NO data document AND NO Auth account, it's a real ghost
        if (!hasAuth) {
          purgedUids.add(uid);
          await completelyDeleteUser(uid);
          deletedCount++;
        }
      }
    }
  }

  logger.info(`Prune finished. Total purged entities: ${deletedCount}`);
  return {deleted: deletedCount};
}

/**
 * @summary Scheduled weekly cleanup of ghost email/password sign-ups.
 */
export const pruneUnverifiedUsersWeekly = onSchedule(
  {
    schedule: "0 0 * * 0",
    timeZone: "UTC",
    region: "australia-southeast1",
  },
  async () => {
    try {
      await runPruneUnverifiedUsers();
    } catch (error) {
      logger.error("Prune unverified users failed", error);
      throw error;
    }
  }
);
