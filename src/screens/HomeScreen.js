import { useMemo } from 'react';
import { Alert, Platform, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useCategoryMap, useData } from '../store';
import { colors, shadow, font } from '../theme';
import { dayLabel, money, monthLabel, shiftMonth, totals, txTitle } from '../utils';
import { EmptyState, Switcher, TxRow } from '../components';

export default function HomeScreen({ month, setMonth, onAdd, onEdit, onSettings }) {
  const insets = useSafeAreaInsets();
  const { data, deleteTransaction } = useData();
  const catMap = useCategoryMap();

  const monthTx = useMemo(
    () =>
      data.transactions
        .filter((t) => t.date.startsWith(month))
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [data.transactions, month],
  );

  const sections = useMemo(() => {
    const byDay = [];
    for (const t of monthTx) {
      const last = byDay[byDay.length - 1];
      if (last && last.date === t.date) last.data.push(t);
      else byDay.push({ date: t.date, data: [t] });
    }
    return byDay.map((s) => ({ ...s, ...totals(s.data) }));
  }, [monthTx]);

  const m = totals(monthTx);
  const allTime = totals(data.transactions);

  const confirmDelete = (tx) => {
    const msg = `${txTitle(tx, catMap[tx.categoryId])} — ${money(tx.amount)}`;
    if (Platform.OS === 'web') {
      // Alert buttons don't work in the browser.
      if (window.confirm(`মুছে ফেলবেন?\n${msg}`)) deleteTransaction(tx.id);
      return;
    }
    Alert.alert('মুছে ফেলবেন?', msg, [
      { text: 'না', style: 'cancel' },
      { text: 'মুছুন', style: 'destructive', onPress: () => deleteTransaction(tx.id) },
    ]);
  };

  const header = (
    <View>
      <View style={[styles.hero, { paddingTop: insets.top + 14 }]}>
        <View style={styles.heroTop}>
          <Text style={styles.hello}>Exp Dot</Text>
          <Pressable onPress={onSettings} hitSlop={10} style={styles.gear}>
            <Ionicons name="settings-outline" size={18} color="#fff" />
          </Pressable>
        </View>

        <Switcher
          light
          label={monthLabel(month)}
          onPrev={() => setMonth(shiftMonth(month, -1))}
          onNext={() => setMonth(shiftMonth(month, 1))}
        />

        <Text style={styles.balanceLabel}>এই মাসের ব্যালেন্স</Text>
        <Text style={[styles.balance, m.balance < 0 && styles.negative]}>{money(m.balance)}</Text>

        <View style={styles.walletPill}>
          <Text style={styles.walletText}>
            মোট জমা{' '}
            <Text style={allTime.balance < 0 && styles.negative}>{money(allTime.balance)}</Text>
          </Text>
        </View>

        <View style={styles.heroStats}>
          <Stat icon="arrow-down" label="আয়" value={m.income} color="#4ADE80" />
          <View style={styles.divider} />
          <Stat icon="arrow-up" label="খরচ" value={m.expense} color="#FCA5A5" />
        </View>
      </View>

      <View style={styles.quickRow}>
        <QuickButton
          label="খরচ"
          icon="arrow-up"
          color={colors.expense}
          bg={colors.expenseSoft}
          onPress={() => onAdd('expense')}
        />
        <QuickButton
          label="আয়"
          icon="arrow-down"
          color={colors.income}
          bg={colors.incomeSoft}
          onPress={() => onAdd('income')}
        />
      </View>

      <Text style={styles.sectionTitle}>লেনদেন</Text>
    </View>
  );

  return (
    <SectionList
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingBottom: 24 }}
      sections={sections}
      keyExtractor={(t) => t.id}
      ListHeaderComponent={header}
      stickySectionHeadersEnabled={false}
      renderSectionHeader={({ section }) => (
        <View style={styles.dayHeader}>
          <Text style={styles.dayLabel}>{dayLabel(section.date)}</Text>
          {section.expense > 0 && (
            <Text style={styles.dayTotal}>খরচ {money(section.expense)}</Text>
          )}
        </View>
      )}
      renderItem={({ item, index, section }) => (
        <View
          style={[
            styles.rowWrap,
            index === 0 && styles.rowFirst,
            index === section.data.length - 1 && styles.rowLast,
          ]}
        >
          <TxRow
            tx={item}
            cat={catMap[item.categoryId]}
            onPress={() => onEdit(item)}
            onLongPress={() => confirmDelete(item)}
          />
        </View>
      )}
      ListEmptyComponent={
        <EmptyState
          title="এই মাসে কোনো লেনদেন নেই"
          text="+ বাটনে চাপ দিয়ে খরচ বা আয় লিখুন"
        />
      }
    />
  );
}

function Stat({ icon, label, value, color }) {
  return (
    <View style={styles.stat}>
      <View style={[styles.statIcon, { backgroundColor: 'rgba(255,255,255,0.15)' }]}>
        <Ionicons name={icon} size={14} color={color} />
      </View>
      <View>
        <Text style={styles.statLabel}>{label}</Text>
        <Text style={styles.statValue}>{money(value)}</Text>
      </View>
    </View>
  );
}

function QuickButton({ label, icon, color, bg, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.quick, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.quickIcon, { backgroundColor: bg }]}>
        <Ionicons name={icon} size={16} color={color} />
      </View>
      <Text style={styles.quickText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    paddingBottom: 48,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  hello: { fontFamily: font.bold, color: '#fff', fontSize: 19 },
  gear: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center', justifyContent: 'center',
  },
  walletPill: {
    alignSelf: 'center', marginTop: 4,
    backgroundColor: 'rgba(255,255,255,0.14)', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20,
  },
  walletText: { fontFamily: font.medium, color: 'rgba(255,255,255,0.9)', fontSize: 12 },
  balanceLabel: { fontFamily: font.regular, color: 'rgba(255,255,255,0.7)', textAlign: 'center', marginTop: 10, fontSize: 13 },
  negative: { color: '#FFB4B4' },
  balance: { fontFamily: font.bold, color: '#fff', textAlign: 'center', fontSize: 34, lineHeight: 46 },
  heroStats: {
    flexDirection: 'row', marginTop: 16, backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 14, paddingVertical: 10,
  },
  divider: { width: 1, backgroundColor: 'rgba(255,255,255,0.18)' },
  stat: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  statIcon: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  statLabel: { fontFamily: font.regular, color: 'rgba(255,255,255,0.7)', fontSize: 12 },
  statValue: { fontFamily: font.semibold, color: '#fff', fontSize: 15 },

  quickRow: { flexDirection: 'row', gap: 10, marginHorizontal: 16, marginTop: -26 },
  quick: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.card, borderRadius: 14, paddingVertical: 12, ...shadow,
  },
  quickIcon: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  quickText: { fontFamily: font.semibold, fontSize: 15, color: colors.text },

  sectionTitle: { fontFamily: font.semibold, fontSize: 16, color: colors.text, marginHorizontal: 20, marginTop: 22 },
  dayHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginHorizontal: 20, marginTop: 14, marginBottom: 6,
  },
  dayLabel: { fontFamily: font.medium, fontSize: 13, color: colors.sub },
  dayTotal: { fontFamily: font.regular, fontSize: 12, color: colors.muted },
  rowWrap: {
    backgroundColor: colors.card, marginHorizontal: 16, paddingHorizontal: 14,
    borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#EEF0F4',
  },
  rowFirst: { borderTopLeftRadius: 14, borderTopRightRadius: 14, paddingTop: 2, borderTopWidth: 1 },
  rowLast: { borderBottomLeftRadius: 14, borderBottomRightRadius: 14, paddingBottom: 2, borderBottomWidth: 1 },
});
