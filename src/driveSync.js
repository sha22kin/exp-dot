import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useData } from './store';
import { buildBackup } from './backup';
import { confirm, notify } from './utils';
import * as drive from './drive';

/*
  Keeps the Google Drive backup up to date while the user is signed in:
  a few seconds after any change, and right away when the app goes to the background.
*/
const LAST_KEY = 'expdot.drive.lastBackup';
const DELAY = 5000;

const DriveContext = createContext(null);

export function DriveProvider({ children }) {
  const { data, importData } = useData();
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | saving | saved | error
  const [lastBackup, setLastBackup] = useState(null);
  const [ready, setReady] = useState(false); // auto backup allowed (after sign-in checks)

  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  const dirty = useRef(false);
  const timer = useRef(null);
  const firstData = useRef(true);

  useEffect(() => {
    AsyncStorage.getItem(LAST_KEY).then((v) => v && setLastBackup(Number(v)));
    drive.restoreSession().then((u) => {
      if (u) {
        setUser(u);
        setReady(true);
      }
    });
  }, []);

  const backupNow = useCallback(async () => {
    if (!dataRef.current) return false;
    clearTimeout(timer.current);
    dirty.current = false;
    setStatus('saving');
    try {
      await drive.uploadBackup(buildBackup(dataRef.current));
      const now = Date.now();
      setLastBackup(now);
      setStatus('saved');
      AsyncStorage.setItem(LAST_KEY, String(now));
      return true;
    } catch (e) {
      console.warn('Drive backup failed', e);
      dirty.current = true; // try again on the next change or background
      setStatus('error');
      return false;
    }
  }, []);

  // Schedule a backup after each change.
  useEffect(() => {
    if (!data) return;
    if (firstData.current) {
      firstData.current = false;
      return;
    }
    if (!user || !ready) return;
    dirty.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(backupNow, DELAY);
  }, [data, user, ready, backupNow]);

  // Save pending changes when the app is closed or sent to the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' && dirty.current && user && ready) backupNow();
    });
    return () => sub.remove();
  }, [user, ready, backupNow]);

  const restoreFromDrive = useCallback(async () => {
    const found = await drive.downloadBackup();
    if (!found) return null;
    return importData(found.data);
  }, [importData]);

  const signIn = useCallback(async () => {
    const u = await drive.signIn();
    if (!u) return;
    setUser(u);
    // On a new phone, bring the old data back before the first upload replaces the Drive file.
    let found = null;
    try {
      found = await drive.downloadBackup();
    } catch (e) {
      console.warn('Drive check failed', e);
    }
    if (found) {
      const when = new Date(found.modifiedTime).toLocaleString();
      const yes = await confirm('Drive-এ backup পাওয়া গেছে', `শেষ backup: ${when}\nডেটা ফেরত আনবেন?`, 'ফেরত আনুন');
      if (yes) {
        const added = importData(found.data);
        notify('ফেরত আনা হয়েছে ✓', `${added}টা এন্ট্রি যোগ হয়েছে।`);
      }
    }
    setReady(true);
    // Short wait so the restored data has rendered before it is uploaded.
    clearTimeout(timer.current);
    timer.current = setTimeout(backupNow, 1500);
  }, [importData, backupNow]);

  // Removes the backup from Drive. Auto backup stays on, so the next change saves a fresh copy.
  const deleteDriveBackup = useCallback(async () => {
    clearTimeout(timer.current);
    dirty.current = false;
    const count = await drive.deleteBackup();
    setLastBackup(null);
    setStatus('idle');
    AsyncStorage.removeItem(LAST_KEY);
    return count;
  }, []);

  const signOut = useCallback(async () => {
    if (dirty.current) await backupNow();
    await drive.signOut();
    setUser(null);
    setReady(false);
    setStatus('idle');
  }, [backupNow]);

  const value = useMemo(
    () => ({
      supported: drive.DRIVE_SUPPORTED,
      configured: drive.driveConfigured,
      user, status, lastBackup, signIn, signOut, backupNow, restoreFromDrive, deleteDriveBackup,
    }),
    [user, status, lastBackup, signIn, signOut, backupNow, restoreFromDrive, deleteDriveBackup],
  );
  return <DriveContext.Provider value={value}>{children}</DriveContext.Provider>;
}

export const useDrive = () => useContext(DriveContext);
