import { prepareProfileAvatarForUpload } from "@/utils/profileImageOptimize";
import { getStorage, ref } from "@react-native-firebase/storage";
import { Platform } from "react-native";

const PROFILE_AVATAR_FILE = "avatar.jpg";

/**
 * @summary Firebase Storage path for a user's profile avatar (single file, overwritten on upload).
 */
export function userProfileAvatarPath(uid: string): string {
  return `users/${uid}/profile/${PROFILE_AVATAR_FILE}`;
}

/**
 * @summary Whether the URI points at a local file from the image picker (not a remote photoURL).
 */
export function isLocalProfileImageUri(uri: string): boolean {
  return uri.startsWith("file://") || uri.startsWith("content://");
}

/**
 * @summary Normalizes a local URI for `putFile` on iOS/Android.
 */
function normalizeLocalUri(localUri: string): string {
  if (Platform.OS === "ios" && localUri.startsWith("file://")) {
    return localUri.replace("file://", "");
  }
  return localUri;
}

/**
 * @summary Uploads (overwrites) the user's profile avatar and returns its download URL.
 * @param uid - Firebase Auth uid.
 * @param localUri - `file://` or `content://` URI from expo-image-picker.
 * @Returns {Promise<string>} HTTPS download URL to store on `users/{uid}.photoURL`.
 */
export async function uploadUserProfileAvatar(
  uid: string,
  localUri: string,
): Promise<string> {
  const compressedUri = await prepareProfileAvatarForUpload(localUri);
  const path = userProfileAvatarPath(uid);
  const imageRef = ref(getStorage(), path);
  await imageRef.putFile(normalizeLocalUri(compressedUri), {
    contentType: "image/jpeg",
  });
  return imageRef.getDownloadURL();
}
