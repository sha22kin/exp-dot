import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { todayKey } from './utils';

const APP_ID = 'hisab-khata';

export function buildBackup(data) {
  return JSON.stringify(
    {
      app: APP_ID,
      version: 1,
      exportedAt: new Date().toISOString(),
      categories: data.categories,
      transactions: data.transactions,
      mess: data.mess,
    },
    null,
    2,
  );
}

// Saves the backup as a .json file.
// Phone: opens the share sheet (save to Files / Drive / WhatsApp ...). Web: downloads it.
export async function exportBackup(data) {
  const json = buildBackup(data);
  const name = `expdot-backup-${todayKey()}.json`;

  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(json);
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Backup ফাইল সেভ করুন',
  });
}

// Lets the user pick a backup .json file. Returns the parsed data, or null if cancelled.
export async function pickBackup() {
  const res = await DocumentPicker.getDocumentAsync({
    type: Platform.OS === 'web' ? 'application/json' : ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets?.length) return null;

  const asset = res.assets[0];
  const text =
    Platform.OS === 'web'
      ? await (asset.file ? asset.file.text() : fetch(asset.uri).then((r) => r.text()))
      : await new File(asset.uri).text();

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('ফাইলটা সঠিক JSON নয়।');
  }
  if (!Array.isArray(parsed?.categories) || !Array.isArray(parsed?.transactions)) {
    throw new Error('এটা Exp Dot-এর backup ফাইল নয়।');
  }
  return { categories: parsed.categories, transactions: parsed.transactions, mess: parsed.mess };
}
