import { useEffect, useMemo, useState } from "react";
import { onSnapshot } from "@react-native-firebase/firestore";
import { auth, db, doc } from "@/services/authService";
import { resolvePronounValue } from "@/constants/pronouns";
import type { UserDoc } from "@/types/type";

type UseUserState = {
  userDoc: UserDoc | null;
  loading: boolean;
  error: string | null;
};

/**
 * @summary Subscribes to the current user's Firestore profile document and exposes it with loading and error states.
 * @throws {never} Hook setup does not throw synchronously.
 * @Returns {UseUserState} Live user profile state for the signed-in user.
 */
export function useUser(): UseUserState {
  // Stores Firestore user document data and request state.
  const [userDoc, setUserDoc] = useState<UserDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const uid = auth.currentUser?.uid;

    // Not signed in (or auth not ready yet): expose empty state.
    if (!uid) {
      setUserDoc(null);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    const userRef = doc(db, "users", uid);
    const unsubscribe = onSnapshot(
      userRef,
      (snap) => {
        const data = snap.data() as Partial<UserDoc> | undefined;
        if (!snap.exists() || !data) {
          setUserDoc(null);
          setLoading(false);
          return;
        }

        setUserDoc({
          email: String(data.email ?? ""),
          firstName: String(data.firstName ?? ""),
          lastName: String(data.lastName ?? ""),
          pronouns:
            resolvePronounValue(
              typeof data.pronouns === "string" ? data.pronouns : null,
            ) || null,
          dateOfBirth: (data.dateOfBirth as any) ?? null,
          role: String(data.role ?? "general"),
          selectedTags: Array.isArray(data.selectedTags)
            ? (data.selectedTags as unknown[]).filter((t) => typeof t === "string") as string[]
            : [],
          onboardingComplete: Boolean(data.onboardingComplete ?? false),
          createdAt: (data.createdAt as any) ?? null,
          photoURL: typeof data.photoURL === "string" ? data.photoURL : undefined,
          authProvider:
            typeof data.authProvider === "string" ? data.authProvider : undefined,
          membershipStatus:
            typeof data.membershipStatus === "string"
              ? data.membershipStatus
              : undefined,
          membershipProvider:
            typeof data.membershipProvider === "string"
              ? data.membershipProvider
              : undefined,
          membershipSku:
            typeof data.membershipSku === "string" ? data.membershipSku : undefined,
          membershipPurchaseToken:
            typeof data.membershipPurchaseToken === "string"
              ? data.membershipPurchaseToken
              : undefined,
          membershipAutoRenew:
            typeof data.membershipAutoRenew === "boolean"
              ? data.membershipAutoRenew
              : undefined,
          membershipUpdatedAt: (data.membershipUpdatedAt as any) ?? null,
        });
        setLoading(false);
      },
      (e: any) => {
        setUserDoc(null);
        setLoading(false);
        setError(e?.message ?? "Failed to load user profile.");
      },
    );

    return () => unsubscribe();
  }, []);

  return useMemo(
    () => ({
      userDoc,
      loading,
      error,
    }),
    [userDoc, loading, error],
  );
}

