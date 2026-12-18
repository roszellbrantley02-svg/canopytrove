import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system';
import { getFirebaseStorage } from '../config/firebase';

const AVATAR_MAX_DIMENSION = 384;
const AVATAR_JPEG_QUALITY = 0.85;

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Compress a picked avatar image to a small square JPEG, upload it to the
 * public avatars/ prefix, and return a stable download URL. Returns null when
 * Firebase Storage isn't configured (the caller keeps the local URI).
 */
export async function uploadProfileAvatar(
  profileId: string,
  localUri: string,
): Promise<string | null> {
  const storage = getFirebaseStorage();
  if (!storage) {
    return null;
  }

  const manipulated = await ImageManipulator.manipulateAsync(
    localUri,
    [{ resize: { width: AVATAR_MAX_DIMENSION } }],
    { compress: AVATAR_JPEG_QUALITY, format: ImageManipulator.SaveFormat.JPEG },
  );

  // Read the manipulated file via expo-file-system instead of fetch().
  // RN's fetch() on local file:// URIs is unreliable on iOS — it can
  // return ok:false, an empty body, or throw. readAsStringAsync with
  // Base64 encoding is the supported, reliable path.
  const base64 = await FileSystem.readAsStringAsync(manipulated.uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const bytes = base64ToUint8Array(base64);

  const fileRef = ref(storage, `avatars/${profileId}/avatar.jpg`);
  await uploadBytes(fileRef, bytes, { contentType: 'image/jpeg' });
  return getDownloadURL(fileRef);
}
