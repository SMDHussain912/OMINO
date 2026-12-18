import { downloadDriveMedia, uploadDriveMedia } from "./google-drive";

export function isChatMediaConfigured() {
  return Boolean(
    process.env.GOOGLE_DRIVE_CLIENT_ID?.trim()
    && process.env.GOOGLE_DRIVE_CLIENT_SECRET?.trim()
    && process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim()
    && process.env.GOOGLE_DRIVE_FOLDER_ID?.trim(),
  );
}

export async function uploadChatMedia(fileName: string, contentType: string, bytes: Uint8Array) {
  return uploadDriveMedia(bytes, contentType, fileName);
}

export async function getChatMedia(fileId: string) {
  return downloadDriveMedia(fileId);
}
