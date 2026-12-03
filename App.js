import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  useFonts, HindSiliguri_400Regular, HindSiliguri_500Medium, HindSiliguri_600SemiBold, HindSiliguri_700Bold,
} from '@expo-google-fonts/hind-siliguri';
import { DataProvider, useData } from './src/store';
import { DriveProvider } from './src/driveSync';
import { colors, font } from './src/theme';
import { thisMonthKey } from './src/utils';
import HomeScreen from './src/screens/HomeScreen';
import EntryScreen from './src/screens/EntryScreen';
import ReportScreen from './src/screens/ReportScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import MessScreen from './src/screens/MessScreen';

export default function App() {
  return (
    <SafeAreaProvider>
      <DataProvider>
        <DriveProvider>
          <Root />
        </DriveProvider>
      </DataProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const { data } = useData();
  const [fontsLoaded, fontError] = useFonts({
    HindSiliguri_400Regular, HindSiliguri_500Medium, HindSiliguri_600SemiBold, HindSiliguri_700Bold,
  });
  const [tab, setTab] = useState('home');
  const [month, setMonth] = useState(thisMonthKey());
  const [entryKind, setEntryKind] = useState(null); // null = entry page closed
  const [editTx, setEditTx] = useState(null); // transaction being edited
  const [showSettings, setShowSettings] = useState(false);
  const [messAdd, setMessAdd] = useState(0); // bumped when + is pressed on the mess tab
  const closeEntry = useCallback(() => {
    setEntryKind(null);
    setEditTx(null);
  }, []);
  const closeSettings = useCallback(() => setShowSettings(false), []);

  if (!data || (!fontsLoaded && !fontError)) {
    return (
      <View style={[styles.fill, styles.center]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (entryKind || editTx) {
    return (
      <>
        <StatusBar style="dark" />
        <EntryScreen
          key={editTx?.id ?? 'new'}
          initialKind={entryKind ?? 'expense'}
          editTx={editTx}
          onClose={closeEntry}
        />
      </>
    );
  }

  if (showSettings) {
    return (
      <>
        <StatusBar style="dark" />
        <SettingsScreen onClose={closeSettings} />
      </>
    );
  }

  return (
    <View style={styles.fill}>
      <StatusBar style={tab === 'home' ? 'light' : 'dark'} />
      {tab === 'home' ? (
        <HomeScreen
          month={month}
          setMonth={setMonth}
          onAdd={setEntryKind}
          onEdit={setEditTx}
          onSettings={() => setShowSettings(true)}
        />
      ) : tab === 'mess' ? (
        <MessScreen month={month} setMonth={setMonth} addSignal={messAdd} />
      ) : (
        <ReportScreen month={month} setMonth={setMonth} />
      )}
      <TabBar
        tab={tab}
        setTab={setTab}
        onAdd={() => (tab === 'mess' ? setMessAdd((n) => n + 1) : setEntryKind('expense'))}
        onSettings={() => setShowSettings(true)}
      />
    </View>
  );
}

function TabBar({ tab, setTab, onAdd, onSettings }) {
  const insets = useSafeAreaInsets();
  const item = (key, icon, label) => {
    const active = tab === key;
    return (
      <Pressable onPress={() => setTab(key)} style={styles.tab}>
        <Ionicons name={active ? icon : `${icon}-outline`} size={22} color={active ? colors.primary : colors.muted} />
        <Text style={[styles.tabText, active && { color: colors.primary }]}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View style={[styles.tabBar, { paddingBottom: insets.bottom + 8 }]}>
      {item('home', 'home', 'হোম')}
      {item('mess', 'people', 'মেস')}
      <View style={styles.tab}>
        <Pressable onPress={onAdd} style={({ pressed }) => [styles.fab, pressed && { transform: [{ scale: 0.95 }] }]}>
          <Ionicons name="add" size={28} color="#fff" />
        </Pressable>
      </View>
      {item('report', 'pie-chart', 'রিপোর্ট')}
      <Pressable onPress={onSettings} style={styles.tab}>
        <Ionicons name="cloud-outline" size={22} color={colors.muted} />
        <Text style={styles.tabText}>ব্যাকআপ</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  tabBar: {
    flexDirection: 'row', backgroundColor: colors.card, paddingTop: 8,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontSize: 11, color: colors.muted, marginTop: 1, fontFamily: font.medium },
  fab: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primary, marginTop: -22,
    alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: colors.card,
    boxShadow: '0px 4px 12px rgba(79, 70, 229, 0.30)',
  },
});
