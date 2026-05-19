/** Returns a trimmed HTTPS URL, or an empty string when the value is not http(s). */
export function normalizeHttpsUrl(raw?: string): string {
  let t = raw?.trim() ?? "";
  if (
    (t.startsWith('"') && t.endsWith('"')) ||
    (t.startsWith("'") && t.endsWith("'"))
  ) {
    t = t.slice(1, -1).trim();
  }
  return /^https?:\/\//i.test(t) ? t : "";
}

/** Resolves a learning attachment to an HTTPS URL (`attachmentDownloadUrl`). */
export function resolveLearningAttachmentUrl(opts: {
  attachmentDownloadUrl?: string;
}): string {
  return normalizeHttpsUrl(opts.attachmentDownloadUrl);
}
