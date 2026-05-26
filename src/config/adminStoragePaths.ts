/**
 * Platform admin documentation in Firebase Storage.
 *
 * Admins upload via GMA-WEB Admin Settings. Each document has a fixed Storage
 * basename under `adminSettings/documentation/`. HTTPS download URLs are stored
 * on Firestore `adminSettings/platform` in `platformDocuments`; the app reads
 * those URLs only — it does not resolve Storage paths at runtime.
 *
 * | Document             | Object path |
 * |----------------------|-------------|
 * | Terms and Conditions | `adminSettings/documentation/terms-and-conditions.{ext}` |
 * | Privacy Policy       | `adminSettings/documentation/privacy-policy.{ext}` |
 */
export const ADMIN_DOCUMENTATION_ROOT = "adminSettings/documentation";

export const PLATFORM_DOCUMENTATION_KEYS = [
  "termsAndConditions",
  "privacyPolicy",
] as const;

export type PlatformDocumentationKey =
  (typeof PLATFORM_DOCUMENTATION_KEYS)[number];

export const PLATFORM_DOCUMENTATION_STORAGE_NAMES: Record<
  PlatformDocumentationKey,
  string
> = {
  termsAndConditions: "terms-and-conditions",
  privacyPolicy: "privacy-policy",
};

export const PLATFORM_DOCUMENTATION_LABELS: Record<
  PlatformDocumentationKey,
  string
> = {
  termsAndConditions: "Terms and Conditions",
  privacyPolicy: "Privacy Policy",
};
