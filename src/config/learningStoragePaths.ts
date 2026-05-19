/**
 * Firebase Storage upload path conventions for `learningVideos` documents.
 *
 * Each Firestore document id `{docId}` owns a folder under `learning/videos/{docId}/`.
 * After upload, copy each object's HTTPS download URL into Firestore. The app
 * reads `videoDownloadUrl`, `thumbnailUrl`, and `attachmentDownloadUrl`; it does
 * not resolve Storage paths at runtime.
 *
 * ## Storage object paths
 *
 * | Asset        | Object path |
 * |--------------|-------------|
 * | Main video   | `learning/videos/{docId}/main.mp4` |
 * | Thumbnail    | `learning/videos/{docId}/thumbnail.jpg` |
 * | Attachments  | `learning/videos/{docId}/attachments/{filename}` (PDFs, slides, etc.) |
 *
 * ## Firestore `learningVideos` fields
 *
 * | Field | Type | Purpose |
 * |-------|------|--------|
 * | `videoDownloadUrl` | string (https) | Main video stream URL. |
 * | `thumbnailUrl` | string (https, optional) | Card / list thumbnail URL (Firebase CDN or any HTTPS). |
 * | `attachmentDownloadUrl` | string (https, optional) | PDF / attachment open-in-browser URL. |
 */
export const LEARNING_STORAGE_ROOT = "learning/videos";

export function learningVideoObjectPath(docId: string): string {
  return `${LEARNING_STORAGE_ROOT}/${docId}/main.mp4`;
}

export function learningThumbnailObjectPath(docId: string): string {
  return `${LEARNING_STORAGE_ROOT}/${docId}/thumbnail.jpg`;
}

/**
 * @param filename - Safe basename only (e.g. `handout.pdf`). Path segments and `..` are stripped.
 */
export function learningAttachmentObjectPath(
  docId: string,
  filename: string,
): string {
  const base =
    filename
      .trim()
      .replace(/^\/+/, "")
      .replace(/\\/g, "/")
      .split("/")
      .pop()
      ?.replace(/\.\./g, "") ?? "resource.pdf";
  return `${LEARNING_STORAGE_ROOT}/${docId}/attachments/${base || "resource.pdf"}`;
}
