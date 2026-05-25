import * as ImageManipulator from "expo-image-manipulator";

/** Target max dimension (px); matches GMA-WEB admin profile optimization scale. */
const PROFILE_MAX_DIMENSION = 800;

/** JPEG quality after resize (0–1). */
const PROFILE_JPEG_QUALITY = 0.85;

/**
 * @summary Resizes and compresses a local profile photo before Firebase Storage upload.
 * @param localUri - `file://` or `content://` URI from the image picker.
 * @Returns {Promise<string>} URI of the compressed JPEG suitable for `putFile`.
 */
export async function prepareProfileAvatarForUpload(
  localUri: string,
): Promise<string> {
  const result = await ImageManipulator.manipulateAsync(
    localUri,
    [{ resize: { width: PROFILE_MAX_DIMENSION } }],
    {
      compress: PROFILE_JPEG_QUALITY,
      format: ImageManipulator.SaveFormat.JPEG,
    },
  );
  return result.uri;
}
