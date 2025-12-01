import { storage } from "./firebase";
import { ref, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";

/**
 * Upload a user profile image
 * @param userId - The user ID
 * @param file - The image file to upload
 * @returns The download URL of the uploaded image
 */
export async function uploadUserProfileImage(userId: string, file: File): Promise<string> {
  // Validate file type
  if (!file.type.startsWith("image/")) {
    throw new Error("File must be an image");
  }

  // Validate file size (max 5MB)
  const maxSize = 5 * 1024 * 1024; // 5MB
  if (file.size > maxSize) {
    throw new Error("Image size must be less than 5MB");
  }

  // Create a reference to the file location
  const storageRef = ref(storage, `user-profiles/${userId}/${Date.now()}_${file.name}`);

  // Upload the file
  await uploadBytes(storageRef, file);

  // Get the download URL
  const downloadURL = await getDownloadURL(storageRef);
  return downloadURL;
}

/**
 * Upload a family profile image
 * @param familyId - The family ID
 * @param file - The image file to upload
 * @returns The download URL of the uploaded image
 */
export async function uploadFamilyProfileImage(familyId: string, file: File): Promise<string> {
  // Validate file type
  if (!file.type.startsWith("image/")) {
    throw new Error("File must be an image");
  }

  // Validate file size (max 5MB)
  const maxSize = 5 * 1024 * 1024; // 5MB
  if (file.size > maxSize) {
    throw new Error("Image size must be less than 5MB");
  }

  // Create a reference to the file location
  const storageRef = ref(storage, `family-profiles/${familyId}/${Date.now()}_${file.name}`);

  // Upload the file
  await uploadBytes(storageRef, file);

  // Get the download URL
  const downloadURL = await getDownloadURL(storageRef);
  return downloadURL;
}

/**
 * Upload a gift image
 * @param userId - The user ID
 * @param giftId - The gift ID
 * @param file - The image file to upload
 * @returns The download URL of the uploaded image
 */
export async function uploadGiftImage(userId: string, giftId: string, file: File): Promise<string> {
  // Validate file type
  if (!file.type.startsWith("image/")) {
    throw new Error("File must be an image");
  }

  // Validate file size (max 5MB)
  const maxSize = 5 * 1024 * 1024; // 5MB
  if (file.size > maxSize) {
    throw new Error("Image size must be less than 5MB");
  }

  // Create a reference to the file location
  const storageRef = ref(storage, `gifts/${userId}/${giftId}/${Date.now()}_${file.name}`);

  // Upload the file
  await uploadBytes(storageRef, file);

  // Get the download URL
  const downloadURL = await getDownloadURL(storageRef);
  return downloadURL;
}

/**
 * Delete an image from storage
 * @param imageUrl - The URL of the image to delete
 */
export async function deleteImage(imageUrl: string): Promise<void> {
  try {
    // Extract the path from the URL
    const url = new URL(imageUrl);
    const path = decodeURIComponent(url.pathname.split("/o/")[1].split("?")[0]);
    const imageRef = ref(storage, path);
    await deleteObject(imageRef);
  } catch (error) {
    console.error("Error deleting image:", error);
    // Don't throw - deletion is best effort
  }
}

