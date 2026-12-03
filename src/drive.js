import Constants from 'expo-constants';
import {
  GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes,
} from '@react-native-google-signin/google-signin';

/*
  Google Drive backup (Android). The backup is one JSON file, "ExpDot-backup.json",
  in the user's own Google Drive. The drive.file scope only lets this app see the
  files it created itself, nothing else in the user's Drive.
*/

export const DRIVE_SUPPORTED = true;

const FILE_NAME = 'ExpDot-backup.json';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const webClientId = Constants.expoConfig?.extra?.googleWebClientId || '';

export const driveConfigured = !!webClientId;

if (driveConfigured) {
  GoogleSignin.configure({ webClientId, scopes: [SCOPE] });
}

const toUser = (u) => (u ? { name: u.user.name ?? u.user.email, email: u.user.email, photo: u.user.photo } : null);

// Signs in again quietly if the user signed in before. Returns the user or null.
export async function restoreSession() {
  if (!driveConfigured) return null;
  try {
    const res = await GoogleSignin.signInSilently();
    return res.type === 'success' ? toUser(res.data) : null;
  } catch {
    return null;
  }
}

// Shows the Google account picker. Returns the user, or null if cancelled.
export async function signIn() {
  if (!driveConfigured) throw new Error('Google Client ID সেট করা হয়নি।');
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return null;
    if (!res.data.scopes?.includes(SCOPE)) {
      const added = await GoogleSignin.addScopes({ scopes: [SCOPE] });
      if (!added || !isSuccessResponse(added)) return null;
    }
    return toUser(res.data);
  } catch (e) {
    if (isErrorWithCode(e) && e.code === statusCodes.IN_PROGRESS) return null;
    if (isErrorWithCode(e) && e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new Error('ফোনে Google Play Services নেই।');
    }
    throw e;
  }
}

export async function signOut() {
  try {
    await GoogleSignin.signOut();
  } catch {
    // already signed out
  }
}

// fetch with the user's access token; on 401 the cached token is dropped and tried once more.
async function driveFetch(url, options = {}, retry = true) {
  const { accessToken } = await GoogleSignin.getTokens();
  const res = await fetch(url, {
    ...options,
    headers: { ...(options.headers || {}), Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401 && retry) {
    await GoogleSignin.clearCachedAccessToken(accessToken);
    return driveFetch(url, options, false);
  }
  if (!res.ok) throw new Error(`Google Drive error ${res.status}`);
  return res;
}

async function findFile() {
  const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&orderBy=modifiedTime desc&fields=files(id,modifiedTime)`,
  );
  const { files } = await res.json();
  return files?.[0] ?? null;
}

// Creates the backup file the first time, then overwrites it.
export async function uploadBackup(json) {
  const existing = await findFile();
  if (existing) {
    await driveFetch(`https://www.googleapis.com/upload/drive/v3/files/${existing.id}?uploadType=media`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: json,
    });
    return;
  }
  const boundary = 'expdot' + Date.now();
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name: FILE_NAME, mimeType: 'application/json' }) +
    `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${json}\r\n--${boundary}--`;
  await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
}

// Deletes every backup file this app made in Drive. Returns how many were deleted.
export async function deleteBackup() {
  const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
  const res = await driveFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id)`);
  const { files = [] } = await res.json();
  for (const f of files) {
    await driveFetch(`https://www.googleapis.com/drive/v3/files/${f.id}`, { method: 'DELETE' });
  }
  return files.length;
}

// Returns { data, modifiedTime } from Drive, or null if there is no backup yet.
export async function downloadBackup() {
  const file = await findFile();
  if (!file) return null;
  const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`);
  const parsed = await res.json();
  if (!Array.isArray(parsed?.categories) || !Array.isArray(parsed?.transactions)) return null;
  return {
    data: { categories: parsed.categories, transactions: parsed.transactions, mess: parsed.mess },
    modifiedTime: file.modifiedTime,
  };
}
