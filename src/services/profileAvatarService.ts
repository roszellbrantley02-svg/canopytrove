import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import * as ImageManipulator from 'expo-image-manipulator';
import { getFirebaseStorage } from '../config/firebase';

const AVATAR_MAX_DIMENSION = 384;
const AVATAR_JPEG_QUALITY = 0.85;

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

  const response = await fetch(manipulated.uri);
  if (!response.ok) {
    throw new Error('Unable to read the picked avatar image.');
  }
  const blob = await response.blob();

  const fileRef = ref(storage, `avatars/${profileId}/avatar.jpg`);
  await uploadBytes(fileRef, blob, { contentType: 'image/jpeg' });
  return getDownloadURL(fileRef);
}
