import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useCategoryMap, useData } from '../store';
import { colors, font } from '../theme';
import { money, monthLabel, shiftMonth, totals } from '../utils';
import { Card, CategoryIcon, EmptyState, Segmented, Switcher } from '../components';

export default function ReportScreen({ month, setMonth }) {
  const insets = useSafeAreaInsets();
  const { data } = useData();
  const catMap = useCategoryMap();

  const [period, setPeriod] = useState('month'); // 'month' | 'year'
  const [kind, setKind] = useState('expense');
  const [open, setOpen] = useState(null);

  const year = month.slice(0, 4);
  const prefix = period === 'month' ? month : year;
  const label = period === 'month' ? monthLabel(month) : `${year} সাল`;
  const shift = (d) => setMonth(period === 'month' ? shiftMonth(month, d) : shiftMonth(month, d * 12));

  const list = useMemo(
    () => data.transactions.filter((t) => t.date.startsWith(prefix)),
    [data.transactions, prefix],
  );
  const t = totals(list);
  const savingRate = t.income > 0 ? Math.round((t.balance / t.income) * 100) : null;

  // Group by category, and inside each category by item text.
  const groups = useMemo(() => {
    const map = {};
    for (const tx of list) {
      if (tx.kind !== kind) continue;
      const g = (map[tx.categoryId] ??= { categoryId: tx.categoryId, total: 0, count: 0, items: {} });
      g.total += tx.amount;
      g.count += 1;
      const name = tx.items?.length ? tx.items.join(', ') : 'অন্যান্য';
      g.items[name] = (g.items[name] || 0) + tx.amount;
    }
    return Object.values(map)
      .map((g) => ({ ...g, items: Object.entries(g.items).sort((a, b) => b[1] - a[1]) }))
      .sort((a, b) => b.total - a.total);
  }, [list, kind]);

  const kindTotal = kind === 'income' ? t.income : t.expense;
  const accent = kind === 'income' ? colors.income : colors.expense;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 14, padding: 16, paddingBottom: 30, gap: 14 }}
    >
      <Text style={styles.title}>রিপোর্ট</Text>

      <Segmented
        value={period}
        onChange={setPeriod}
        options={[
          { value: 'month', label: 'মাসিক' },
          { value: 'year', label: 'বাৎসরিক' },
        ]}
      />
      <Switcher label={label} onPrev={() => shift(-1)} onNext={() => shift(1)} />

      {/* Summary */}
      <View style={styles.summaryRow}>
        <SummaryBox label="আয়" value={t.income} color={colors.income} bg={colors.incomeSoft} icon="arrow-down" />
        <SummaryBox label="খরচ" value={t.expense} color={colors.expense} bg={colors.expenseSoft} icon="arrow-up" />
      </View>
      <Card style={styles.balanceCard}>
        <View>
          <Text style={styles.balanceLabel}>{t.balance >= 0 ? 'জমা (আয় − খরচ)' : 'ঘাটতি (আয় − খরচ)'}</Text>
          <Text style={[styles.balanceValue, { color: t.balance >= 0 ? colors.income : colors.expense }]}>
            {money(t.balance)}
          </Text>
        </View>
        {savingRate !== null && (
          <View style={[styles.ratePill, { backgroundColor: savingRate >= 0 ? colors.incomeSoft : colors.expenseSoft }]}>
            <Text style={{ color: savingRate >= 0 ? colors.income : colors.expense, fontFamily: font.bold, fontSize: 12 }}>
              আয়ের {savingRate}% {savingRate >= 0 ? 'জমেছে' : 'বেশি খরচ'}
            </Text>
          </View>
        )}
      </Card>

      {/* Type-wise breakdown */}
      <View style={styles.breakHead}>
        <Text style={styles.sectionTitle}>ধরন অনুযায়ী</Text>
        <View style={{ width: 150 }}>
          <Segmented
            value={kind}
            onChange={(k) => { setKind(k); setOpen(null); }}
            options={[
              { value: 'expense', label: 'খরচ', color: colors.expense },
              { value: 'income', label: 'আয়', color: colors.income },
            ]}
          />
        </View>
      </View>

      {groups.length === 0 ? (
        <Card>
          <EmptyState icon="pie-chart-outline" title="কোনো তথ্য নেই" text={`${label}-এ কোনো ${kind === 'income' ? 'আয়' : 'খরচ'} লেখা হয়নি।`} />
        </Card>
      ) : (
        <Card style={{ paddingVertical: 6 }}>
          {/* stacked share bar */}
          <View style={styles.stack}>
            {groups.map((g) => (
              <View
                key={g.categoryId}
                style={{ flex: g.total, backgroundColor: catMap[g.categoryId]?.color ?? colors.muted }}
              />
            ))}
          </View>

          {groups.map((g, idx) => {
            const c = catMap[g.categoryId];
            const pct = kindTotal ? Math.round((g.total / kindTotal) * 100) : 0;
            const isOpen = open === g.categoryId;
            return (
              <View key={g.categoryId} style={[styles.groupRow, idx > 0 && styles.groupBorder]}>
                <Pressable onPress={() => setOpen(isOpen ? null : g.categoryId)} style={styles.groupHead}>
                  <CategoryIcon cat={c} size={38} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={styles.groupTop}>
                      <Text style={styles.groupName}>{c?.name ?? 'অজানা'}</Text>
                      <Text style={[styles.groupAmount, { color: accent }]}>{money(g.total)}</Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: c?.color ?? colors.muted }]} />
                    </View>
                    <Text style={styles.groupMeta}>{pct}% · {g.count} বার</Text>
                  </View>
                  <Ionicons
                    name={isOpen ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={colors.muted}
                    style={{ marginLeft: 8 }}
                  />
                </Pressable>
                {isOpen && (
                  <View style={styles.itemList}>
                    {g.items.map(([name, amt]) => (
                      <View key={name} style={styles.itemRow}>
                        <Text style={styles.itemName} numberOfLines={1}>{name}</Text>
                        <Text style={styles.itemAmt}>{money(amt)}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </Card>
      )}
    </ScrollView>
  );
}

function SummaryBox({ label, value, color, bg, icon }) {
  return (
    <Card style={{ flex: 1 }}>
      <View style={[styles.sumIcon, { backgroundColor: bg }]}>
        <Ionicons name={icon} size={16} color={color} />
      </View>
      <Text style={styles.sumLabel}>মোট {label}</Text>
      <Text style={[styles.sumValue, { color }]}>{money(value)}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontFamily: font.bold, color: colors.text },
  summaryRow: { flexDirection: 'row', gap: 12 },
  sumIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  sumLabel: { fontFamily: font.regular, color: colors.sub, fontSize: 13, marginTop: 10 },
  sumValue: { fontSize: 18, fontFamily: font.semibold },

  balanceCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balanceLabel: { fontFamily: font.regular, color: colors.sub, fontSize: 13 },
  balanceValue: { fontSize: 22, fontFamily: font.bold },
  ratePill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 },

  breakHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  sectionTitle: { fontSize: 16, fontFamily: font.semibold, color: colors.text },

  stack: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', marginVertical: 10, gap: 2 },
  groupRow: { paddingVertical: 10 },
  groupBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  groupHead: { flexDirection: 'row', alignItems: 'center' },
  groupTop: { flexDirection: 'row', justifyContent: 'space-between' },
  groupName: { fontSize: 15, fontFamily: font.bold, color: colors.text },
  groupAmount: { fontSize: 15, fontFamily: font.bold },
  barTrack: { height: 6, backgroundColor: colors.bg, borderRadius: 3, marginTop: 7, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  groupMeta: { fontFamily: font.regular, fontSize: 11, color: colors.sub, marginTop: 4 },

  itemList: { marginTop: 8, marginLeft: 50, backgroundColor: colors.bg, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7 },
  itemName: { fontFamily: font.regular, flex: 1, fontSize: 13, color: colors.text, marginRight: 10 },
  itemAmt: { fontSize: 13, fontFamily: font.bold, color: colors.text },
});
