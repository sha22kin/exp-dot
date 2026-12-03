import { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useData } from '../store';
import { colors, font } from '../theme';
import { confirm, dayKey, dayLabel, notify } from '../utils';
import { useDrive } from '../driveSync';
import { exportBackup, pickBackup } from '../backup';
import { Card } from '../components';

const DEVELOPER = {
  name: 'Shakin Al Hassan Emon',
  facebook: 'https://www.facebook.com/shakin.al.hassan.emon/',
  github: 'https://github.com/sha22kin',
  phone: '', // e.g. '+8801XXXXXXXXX' — shown only when filled in
};

export default function SettingsScreen({ onClose }) {
  const insets = useSafeAreaInsets();
  const { data, importData } = useData();
  const [busy, setBusy] = useState(null); // 'export' | 'import' | null

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const doExport = async () => {
    setBusy('export');
    try {
      await exportBackup(data);
    } catch (e) {
      notify('Backup হয়নি', String(e?.message ?? e));
    } finally {
      setBusy(null);
    }
  };

  const doImport = async () => {
    setBusy('import');
    try {
      const incoming = await pickBackup();
      if (!incoming) return;
      const added = importData(incoming);
      notify(
        'Backup ফেরত আনা হয়েছে ✓',
        added > 0
          ? `${added}টা নতুন এন্ট্রি যোগ হয়েছে।`
          : 'নতুন কিছু পাওয়া যায়নি — সব এন্ট্রি আগে থেকেই আছে।',
      );
    } catch (e) {
      notify('ফেরত আনা যায়নি', String(e?.message ?? e));
    } finally {
      setBusy(null);
    }
  };

  const income = data.transactions.filter((t) => t.kind === 'income').length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={onClose} hitSlop={12} style={styles.iconBtn}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>ব্যাকআপ ও সেটিংস</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 30 }}>
        <Card style={styles.stats}>
          <Stat value={data.transactions.length} label="মোট এন্ট্রি" />
          <Stat value={data.transactions.length - income} label="খরচ" />
          <Stat value={income} label="আয়" />
          <Stat value={data.categories.length} label="ধরন" />
        </Card>

        <DriveCard />

        <Card>
          <View style={styles.rowHead}>
            <View style={[styles.bigIcon, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name="cloud-download-outline" size={24} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Backup নিন</Text>
              <Text style={styles.text}>সব হিসাব একটা ফাইলে সেভ করুন</Text>
            </View>
          </View>
          <Btn label="ডাউনলোড করুন" icon="download" onPress={doExport} loading={busy === 'export'} />
        </Card>

        <Card>
          <View style={styles.rowHead}>
            <View style={[styles.bigIcon, { backgroundColor: colors.incomeSoft }]}>
              <Ionicons name="cloud-upload-outline" size={24} color={colors.income} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Backup থেকে ফেরত আনুন</Text>
              <Text style={styles.text}>আগের ফাইল থেকে হিসাব যোগ করুন</Text>
            </View>
          </View>
          <Btn
            label="ফাইল বাছাই করুন"
            icon="folder-open"
            onPress={doImport}
            loading={busy === 'import'}
            color={colors.income}
          />
        </Card>

        <View style={styles.tip}>
          <Ionicons name="information-circle" size={18} color={colors.primary} />
          <Text style={styles.tipText}>Uninstall বা ফোন বদলালে হিসাব মুছে যায় — মাঝে মাঝে backup নিন।</Text>
        </View>

        {/* About + developer */}
        <Card style={styles.about}>
          <Image source={require('../../assets/logo.png')} style={styles.logo} resizeMode="contain" />
          <Text style={styles.version}>সংস্করণ {Constants.expoConfig?.version ?? '1.0.0'}</Text>

          <View style={styles.devBox}>
            <Text style={styles.devLabel}>ডেভেলপার</Text>
            <Text style={styles.devName}>{DEVELOPER.name}</Text>
            <View style={styles.links}>
              <LinkBtn icon="logo-facebook" label="Facebook" color="#1877F2" url={DEVELOPER.facebook} />
              <LinkBtn icon="logo-github" label="GitHub" color="#111827" url={DEVELOPER.github} />
              {DEVELOPER.phone ? (
                <LinkBtn icon="call" label="কল" color={colors.income} url={`tel:${DEVELOPER.phone}`} />
              ) : null}
            </View>
            {DEVELOPER.phone ? <Text style={styles.devPhone}>{DEVELOPER.phone}</Text> : null}
          </View>
        </Card>
      </ScrollView>
    </View>
  );
}

function Stat({ value, label }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function backupTime(ts) {
  const d = new Date(ts);
  return `${dayLabel(dayKey(d))}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// Google Drive auto backup: sign in once, then every change is saved to Drive.
function DriveCard() {
  const drive = useDrive();
  const [busy, setBusy] = useState(null); // 'signin' | 'backup' | 'restore' | null
  if (!drive?.supported) return null;

  const run = async (kind, fn) => {
    setBusy(kind);
    try {
      await fn();
    } catch (e) {
      notify('সমস্যা হয়েছে', String(e?.message ?? e));
    } finally {
      setBusy(null);
    }
  };

  const statusText =
    drive.status === 'saving'
      ? 'Backup হচ্ছে…'
      : drive.status === 'error'
        ? 'শেষ চেষ্টা ব্যর্থ — ইন্টারনেট দেখুন'
        : drive.lastBackup
          ? `শেষ backup: ${backupTime(drive.lastBackup)}`
          : 'এখনো backup হয়নি';

  return (
    <Card>
      <View style={styles.rowHead}>
        <View style={[styles.bigIcon, { backgroundColor: '#E8F0FE' }]}>
          <Ionicons name="logo-google" size={22} color="#1A73E8" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Google Drive অটো Backup</Text>
          {drive.user ? (
            <>
              <Text style={styles.text} numberOfLines={1}>{drive.user.email}</Text>
              <Text style={[styles.text, drive.status === 'error' && { color: colors.expense }]}>{statusText}</Text>
            </>
          ) : (
            <Text style={styles.text}>লগইন করলে প্রতিটি হিসাব নিজে থেকে Drive-এ সেভ হবে</Text>
          )}
        </View>
      </View>

      {!drive.configured ? (
        <Text style={[styles.text, { color: colors.expense }]}>Google Client ID সেট করা হয়নি (app.json → extra.googleWebClientId)</Text>
      ) : drive.user ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Btn
                label="এখনই Backup"
                icon="cloud-upload"
                loading={busy === 'backup'}
                onPress={() => run('backup', async () => {
                  if (await drive.backupNow()) notify('Backup হয়েছে ✓');
                })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Btn
                label="ফেরত আনুন"
                icon="cloud-download"
                color={colors.income}
                loading={busy === 'restore'}
                onPress={() => run('restore', async () => {
                  const added = await drive.restoreFromDrive();
                  if (added === null) notify('Drive-এ কোনো backup নেই');
                  else notify('ফেরত আনা হয়েছে ✓', added > 0 ? `${added}টা নতুন এন্ট্রি যোগ হয়েছে।` : 'সব এন্ট্রি আগে থেকেই আছে।');
                })}
              />
            </View>
          </View>
          <View style={styles.smallRow}>
            <Pressable
              disabled={!!busy}
              onPress={() => run('wipe', async () => {
                const ok = await confirm(
                  'Drive-এর backup মুছে ফেলবেন?',
                  'Google Drive-এ রাখা আগের সব backup মুছে যাবে। ফোনের হিসাব থাকবে, পরের এন্ট্রি থেকে নতুন backup শুরু হবে।',
                );
                if (!ok) return;
                const n = await drive.deleteDriveBackup();
                notify(n > 0 ? 'Drive backup মুছে ফেলা হয়েছে ✓' : 'Drive-এ কোনো backup ছিল না');
              })}
              style={styles.signOut}
            >
              {busy === 'wipe' ? (
                <ActivityIndicator size="small" color={colors.expense} />
              ) : (
                <Text style={[styles.signOutText, { color: colors.expense }]}>Drive backup মুছুন</Text>
              )}
            </Pressable>
            <Pressable onPress={() => run('signout', drive.signOut)} style={styles.signOut}>
              <Text style={styles.signOutText}>লগআউট</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Btn
          label="Google দিয়ে লগইন"
          icon="logo-google"
          color="#1A73E8"
          loading={busy === 'signin'}
          onPress={() => run('signin', drive.signIn)}
        />
      )}
    </Card>
  );
}

function LinkBtn({ icon, label, color, url }) {
  return (
    <Pressable
      onPress={() => Linking.openURL(url).catch(() => notify('লিংক খোলা যায়নি', url))}
      style={({ pressed }) => [styles.linkBtn, pressed && { opacity: 0.6 }]}
    >
      <Ionicons name={icon} size={18} color={color} />
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

function Btn({ label, icon, onPress, loading, color = colors.primary }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      style={({ pressed }) => [styles.btn, { backgroundColor: color, opacity: pressed || loading ? 0.75 : 1 }]}
    >
      {loading ? <ActivityIndicator color="#fff" /> : <Ionicons name={icon} size={18} color="#fff" />}
      <Text style={styles.btnText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 12, paddingBottom: 8,
  },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontFamily: font.semibold, color: colors.text },

  stats: { flexDirection: 'row', paddingVertical: 18 },
  statValue: { fontSize: 20, fontFamily: font.bold, color: colors.text },
  statLabel: { fontFamily: font.regular, fontSize: 12, color: colors.sub, marginTop: 2 },

  rowHead: { flexDirection: 'row', gap: 14, marginBottom: 14 },
  bigIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontFamily: font.bold, color: colors.text },
  text: { fontFamily: font.regular, fontSize: 13, color: colors.sub, marginTop: 4, lineHeight: 20 },

  btn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 13, borderRadius: 14,
  },
  btnText: { color: '#fff', fontFamily: font.bold, fontSize: 15 },

  tip: {
    flexDirection: 'row', gap: 10, backgroundColor: colors.primarySoft, padding: 14, borderRadius: 16,
  },
  tipText: { fontFamily: font.regular, flex: 1, fontSize: 13, color: colors.primaryDark, lineHeight: 20 },
  smallRow: { flexDirection: 'row', justifyContent: 'space-between' },
  signOut: { paddingVertical: 6, paddingHorizontal: 8, minHeight: 32, justifyContent: 'center' },
  signOutText: { fontFamily: font.medium, fontSize: 13, color: colors.sub },
  about: { alignItems: 'center', paddingTop: 20 },
  logo: { width: 150, height: 118 },
  version: { fontFamily: font.regular, color: colors.muted, fontSize: 12, marginTop: 4 },
  devBox: {
    alignSelf: 'stretch', alignItems: 'center', marginTop: 16, paddingTop: 14,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  devLabel: { fontFamily: font.regular, fontSize: 12, color: colors.muted },
  devName: { fontFamily: font.semibold, fontSize: 16, color: colors.text },
  devPhone: { fontFamily: font.regular, fontSize: 13, color: colors.sub, marginTop: 8 },
  links: { flexDirection: 'row', gap: 8, marginTop: 12 },
  linkBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 10, borderWidth: 1, borderColor: colors.border,
  },
  linkText: { fontFamily: font.medium, fontSize: 13, color: colors.text },
});
