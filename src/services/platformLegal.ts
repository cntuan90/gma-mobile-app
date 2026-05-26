import {
  PLATFORM_DOCUMENTATION_KEYS,
  type PlatformDocumentationKey,
} from "@/config/adminStoragePaths";
import { db } from "@/services/authService";
import { normalizeHttpsUrl } from "@/services/learningStorageUrls";
import { doc, getDoc } from "@react-native-firebase/firestore";

export type PlatformDocumentMeta = {
  fileName: string;
  fileURL: string;
};

export type PlatformDocuments = Partial<
  Record<PlatformDocumentationKey, PlatformDocumentMeta>
>;

let cachedDocuments: PlatformDocuments | undefined;
let inFlight: Promise<PlatformDocuments> | null = null;

function parsePlatformDocuments(
  data: Record<string, unknown> | undefined,
): PlatformDocuments {
  const docs: PlatformDocuments = {};
  if (!data) return docs;

  const raw = data.platformDocuments;
  if (raw && typeof raw === "object") {
    for (const key of PLATFORM_DOCUMENTATION_KEYS) {
      const entry = (raw as Record<string, unknown>)[key];
      if (!entry || typeof entry !== "object") continue;
      const fileURL =
        typeof (entry as PlatformDocumentMeta).fileURL === "string"
          ? normalizeHttpsUrl((entry as PlatformDocumentMeta).fileURL)
          : "";
      const fileName =
        typeof (entry as PlatformDocumentMeta).fileName === "string"
          ? (entry as PlatformDocumentMeta).fileName
          : "";
      if (fileURL) docs[key] = { fileURL, fileName };
    }
  }

  if (
    !docs.termsAndConditions &&
    typeof data.termsPolicyFileURL === "string" &&
    data.termsPolicyFileURL
  ) {
    docs.termsAndConditions = {
      fileURL: normalizeHttpsUrl(data.termsPolicyFileURL),
      fileName:
        typeof data.termsPolicyFileName === "string"
          ? data.termsPolicyFileName
          : "",
    };
  }

  return docs;
}

/**
 * @summary Loads all platform legal document URLs with at most one Firestore read per app session.
 */
export function getPlatformLegalDocuments(): Promise<PlatformDocuments> {
  if (cachedDocuments !== undefined) {
    return Promise.resolve(cachedDocuments);
  }
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const snap = await getDoc(doc(db, "adminSettings", "platform"));
      cachedDocuments = parsePlatformDocuments(
        snap.exists() ? (snap.data() as Record<string, unknown>) : undefined,
      );
      return cachedDocuments;
    } catch (error) {
      console.error("Failed to load platform legal documents:", error);
      cachedDocuments = {};
      return cachedDocuments;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

/** @summary Returns one document URL from the cached platform settings read. */
export async function getPlatformDocumentURL(
  key: PlatformDocumentationKey,
): Promise<string> {
  const docs = await getPlatformLegalDocuments();
  return docs[key]?.fileURL ?? "";
}
