import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useCategoryMap, useData } from '../store';
import { colors, shadow, font } from '../theme';
import { confirm, dayLabel, money, notify, shiftDay, todayKey, uid } from '../utils';
import { Card, CategoryIcon, PromptModal, Segmented } from '../components';

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// editTx: when given, the page edits that one transaction instead of adding new ones.
export default function EntryScreen({ initialKind = 'expense', editTx = null, onClose }) {
  const insets = useSafeAreaInsets();
  const { data, addCategory, addItem, addTransactions, updateTransaction, deleteTransaction } = useData();
  const catMap = useCategoryMap();
  const editing = !!editTx;

  const [kind, setKind] = useState(editTx?.kind ?? initialKind);
  const [date, setDate] = useState(editTx?.date ?? todayKey());
  const [catId, setCatId] = useState(editTx?.categoryId ?? null);
  const [selected, setSelected] = useState(editTx?.items ?? []);
  const [query, setQuery] = useState('');
  const [amount, setAmount] = useState(editTx ? String(editTx.amount) : '');
  const [lines, setLines] = useState([]);
  const [showNewCat, setShowNewCat] = useState(false);
  const amountRef = useRef(null);

  // Android back button closes this page.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const accent = kind === 'income' ? colors.income : colors.expense;
  const cats = data.categories.filter((c) => c.kind === kind);
  const cat = catId ? catMap[catId] : null;

  // How often each item was used -> most-used items are suggested first.
  const usage = useMemo(() => {
    const u = {};
    for (const t of data.transactions) {
      for (const it of t.items || []) {
        const k = `${t.categoryId}|${it.toLowerCase()}`;
        u[k] = (u[k] || 0) + 1;
      }
    }
    return u;
  }, [data.transactions]);

  const q = query.trim();
  const suggestions = useMemo(() => {
    if (!cat) return [];
    const ql = q.toLowerCase();
    const score = (i) => usage[`${cat.id}|${i.toLowerCase()}`] || 0;
    return cat.items
      .filter((i) => !ql || i.toLowerCase().includes(ql))
      .sort((a, b) => score(b) - score(a));
  }, [cat, q, usage]);
  const canCreate = !!cat && !!q && !cat.items.some((i) => sameName(i, q));

  // Lay unselected items into 3 rows that scroll sideways. Items go in most-used
  // order, each into the currently shortest row, so the most-used sit on the left.
  const itemRows = useMemo(() => {
    const rest = suggestions.filter((s) => !selected.includes(s));
    if (!rest.length) return [];
    const rows = [[], [], []];
    const widths = [0, 0, 0];
    for (const s of rest) {
      const r = widths.indexOf(Math.min(...widths));
      rows[r].push(s);
      widths[r] += s.length + 4; // rough chip width: text + padding
    }
    return rows.filter((r) => r.length);
  }, [suggestions, selected]);

  const switchKind = (k) => {
    setKind(k);
    setCatId(null);
    setSelected([]);
    setQuery('');
  };

  const pickCategory = (id) => {
    if (id === catId) return;
    setCatId(id);
    setSelected([]);
    setQuery('');
  };

  const toggleItem = (name) =>
    setSelected((s) => (s.includes(name) ? s.filter((x) => x !== name) : [...s, name]));

  const createItem = () => {
    if (!canCreate) return;
    addItem(cat.id, q);
    setSelected((s) => [...s, q]);
    setQuery('');
  };

  const onQuerySubmit = () => {
    if (!q || !cat) return;
    const existing = cat.items.find((i) => sameName(i, q));
    if (existing) {
      if (!selected.includes(existing)) toggleItem(existing);
      setQuery('');
    } else {
      createItem();
    }
  };

  const amt = parseFloat(amount.replace(/,/g, '')) || 0;
  const currentReady = !!cat && amt > 0;
  const currentLine = () => ({ key: uid(), kind, categoryId: cat.id, items: selected, amount: amt });

  const addLine = () => {
    if (!cat) return Alert.alert('ধরন বাছুন', 'আগে উপরের থেকে একটা ধরন (যেমন বাজার) বাছাই করুন।');
    if (!(amt > 0)) return amountRef.current?.focus();
    setLines((l) => [...l, currentLine()]);
    setSelected([]);
    setAmount('');
    setQuery('');
  };

  const removeLine = (key) => setLines((l) => l.filter((x) => x.key !== key));

  const pending = currentReady ? [...lines, currentLine()] : lines;
  const sum = (k) => pending.filter((l) => l.kind === k).reduce((s, l) => s + l.amount, 0);
  const expenseTotal = sum('expense');
  const incomeTotal = sum('income');

  const submit = () => {
    if (editing) {
      if (!cat) return notify('ধরন বাছুন', 'একটা ধরন বাছাই করুন।');
      if (!(amt > 0)) return notify('টাকার পরিমাণ লিখুন');
      updateTransaction(editTx.id, { kind, categoryId: cat.id, items: selected, amount: amt, date });
      onClose();
      return;
    }
    if (!pending.length) {
      return Alert.alert('কিছু লেখা হয়নি', 'ধরন বাছুন আর টাকার পরিমাণ লিখুন।');
    }
    addTransactions(
      pending.map(({ kind: k, categoryId, items, amount: a }) => ({ kind: k, categoryId, items, amount: a, date })),
    );
    onClose();
  };

  const remove = async () => {
    const ok = await confirm('এই এন্ট্রি মুছে ফেলবেন?', `${editTx.items?.join(', ') || cat?.name || ''} — ${money(editTx.amount)}`);
    if (!ok) return;
    deleteTransaction(editTx.id);
    onClose();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={onClose} hitSlop={12} style={styles.iconBtn}>
          <Ionicons name="close" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{editing ? 'এন্ট্রি এডিট' : 'নতুন এন্ট্রি'}</Text>
        {editing ? (
          <Pressable onPress={remove} hitSlop={12} style={styles.iconBtn}>
            <Ionicons name="trash-outline" size={22} color={colors.expense} />
          </Pressable>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 30, gap: 14 }}
        keyboardShouldPersistTaps="handled"
      >
        <Segmented
          value={kind}
          onChange={switchKind}
          options={[
            { value: 'expense', label: 'খরচ', color: colors.expense },
            { value: 'income', label: 'আয়', color: colors.income },
          ]}
        />

        {/* Date */}
        <View style={styles.dateRow}>
          <Pressable onPress={() => setDate(shiftDay(date, -1))} hitSlop={10} style={styles.dateBtn}>
            <Ionicons name="chevron-back" size={18} color={colors.text} />
          </Pressable>
          <View style={styles.dateLabelWrap}>
            <Ionicons name="calendar-outline" size={16} color={colors.sub} />
            <Text style={styles.dateLabel}>{dayLabel(date)}</Text>
          </View>
          <Pressable
            onPress={() => date < todayKey() && setDate(shiftDay(date, 1))}
            hitSlop={10}
            style={[styles.dateBtn, date >= todayKey() && { opacity: 0.3 }]}
          >
            <Ionicons name="chevron-forward" size={18} color={colors.text} />
          </Pressable>
        </View>

        {/* Step 1: category */}
        <Card>
          <StepTitle n={1} text={kind === 'income' ? 'আয়ের উৎস' : 'খরচের ধরন'} />
          <View style={styles.catGrid}>
            {cats.map((c) => {
              const active = c.id === catId;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => pickCategory(c.id)}
                  style={[styles.catTile, active && { borderColor: c.color, backgroundColor: c.color + '14' }]}
                >
                  <CategoryIcon cat={c} size={38} />
                  <Text style={[styles.catName, active && { color: c.color }]} numberOfLines={1}>
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable onPress={() => setShowNewCat(true)} style={[styles.catTile, styles.catAdd]}>
              <View style={styles.addCircle}>
                <Ionicons name="add" size={22} color={colors.primary} />
              </View>
              <Text style={[styles.catName, { color: colors.primary }]}>নতুন</Text>
            </Pressable>
          </View>
        </Card>

        {/* Step 2: items */}
        {cat && (
          <Card>
            <StepTitle n={2} text={`${cat.name} — কী কী?`} hint="ঐচ্ছিক" />

            {selected.length > 0 && (
              <View style={[styles.chips, { marginBottom: 10 }]}>
                {selected.map((s) => (
                  <Pressable
                    key={s}
                    onPress={() => toggleItem(s)}
                    style={[styles.chip, { backgroundColor: cat.color, borderColor: cat.color }]}
                  >
                    <Text style={[styles.chipText, { color: '#fff' }]}>{s}</Text>
                    <Ionicons name="close" size={14} color="#fff" />
                  </Pressable>
                ))}
              </View>
            )}

            <View style={styles.searchBox}>
              <Ionicons name="search" size={18} color={colors.muted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={onQuerySubmit}
                placeholder="খুঁজুন বা নতুন নাম লিখুন…"
                placeholderTextColor={colors.muted}
                style={styles.searchInput}
                returnKeyType="done"
                blurOnSubmit={false}
              />
            </View>

            {canCreate && (
              <Pressable onPress={createItem} style={[styles.chip, styles.chipNew, { marginTop: 10, alignSelf: 'flex-start' }]}>
                <Ionicons name="add" size={16} color={colors.primary} />
                <Text style={[styles.chipText, { color: colors.primary }]}>“{q}” যোগ করুন</Text>
              </Pressable>
            )}
            {itemRows.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                style={styles.itemScroll}
                contentContainerStyle={styles.itemScrollContent}
              >
                <View style={{ gap: 8 }}>
                  {itemRows.map((row, ri) => (
                    <View key={ri} style={styles.itemRow}>
                      {row.map((s) => (
                        <Pressable key={s} onPress={() => toggleItem(s)} style={styles.chip}>
                          <Text style={styles.chipText}>{s}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            )}
            {!canCreate && suggestions.length === 0 && (
              <Text style={styles.hint}>উপরে নাম লিখে যোগ করুন</Text>
            )}
          </Card>
        )}

        {/* Step 3: amount */}
        {cat && (
          <Card>
            <StepTitle n={3} text="টাকার পরিমাণ" />
            <View style={styles.amountRow}>
              <View style={[styles.amountBox, { borderColor: amt > 0 ? accent : colors.border }]}>
                <Text style={[styles.taka, { color: accent }]}>৳</Text>
                <TextInput
                  ref={amountRef}
                  value={amount}
                  onChangeText={(t) => setAmount(t.replace(/[^0-9.]/g, ''))}
                  placeholder="0"
                  placeholderTextColor={colors.muted}
                  keyboardType="decimal-pad"
                  style={styles.amountInput}
                  onSubmitEditing={editing ? undefined : addLine}
                />
              </View>
              {!editing && (
                <Pressable
                  onPress={addLine}
                  style={({ pressed }) => [styles.addLineBtn, { opacity: pressed ? 0.7 : 1 }]}
                >
                  <Ionicons name="add" size={20} color={colors.primary} />
                  <Text style={styles.addLineText}>আরো</Text>
                </Pressable>
              )}
            </View>
          </Card>
        )}

        {/* Lines added so far */}
        {lines.length > 0 && (
          <Card>
            <Text style={styles.listTitle}>এই এন্ট্রিতে আছে</Text>
            {lines.map((l) => {
              const c = catMap[l.categoryId];
              return (
                <View key={l.key} style={styles.line}>
                  <View style={[styles.dot, { backgroundColor: c?.color }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lineTitle} numberOfLines={2}>
                      {l.items.length ? l.items.join(', ') : c?.name}
                    </Text>
                    <Text style={styles.lineSub}>{c?.name}</Text>
                  </View>
                  <Text
                    style={[styles.lineAmount, { color: l.kind === 'income' ? colors.income : colors.text }]}
                  >
                    {money(l.amount)}
                  </Text>
                  <Pressable onPress={() => removeLine(l.key)} hitSlop={10} style={{ marginLeft: 10 }}>
                    <Ionicons name="close-circle" size={20} color={colors.muted} />
                  </Pressable>
                </View>
              );
            })}
          </Card>
        )}
      </ScrollView>

      {/* Bottom submit bar */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.totalLabel}>মোট</Text>
          <Text style={[styles.totalValue, { color: accent }]}>
            {money(editing ? amt : kind === 'income' ? incomeTotal : expenseTotal)}
          </Text>
          {expenseTotal > 0 && incomeTotal > 0 && (
            <Text style={styles.totalMixed}>
              খরচ {money(expenseTotal)} · আয় {money(incomeTotal)}
            </Text>
          )}
        </View>
        <Pressable
          onPress={submit}
          style={({ pressed }) => [
            styles.submit,
            { backgroundColor: pending.length || editing ? colors.primary : colors.muted, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Ionicons name="checkmark" size={20} color="#fff" />
          <Text style={styles.submitText}>{editing ? 'আপডেট করুন' : 'সেভ করুন'}</Text>
        </Pressable>
      </View>

      <PromptModal
        visible={showNewCat}
        title={kind === 'income' ? 'নতুন আয়ের উৎস' : 'নতুন খরচের ধরন'}
        placeholder={kind === 'income' ? 'যেমন: ভাড়া আয়' : 'যেমন: শিক্ষা'}
        onCancel={() => setShowNewCat(false)}
        onSubmit={(name) => {
          const existing = cats.find((c) => sameName(c.name, name));
          pickCategory(existing ? existing.id : addCategory(kind, name));
          setShowNewCat(false);
        }}
      />
    </KeyboardAvoidingView>
  );
}

function StepTitle({ n, text, hint }) {
  return (
    <View style={styles.stepRow}>
      <View style={styles.stepNum}>
        <Text style={styles.stepNumText}>{n}</Text>
      </View>
      <Text style={styles.stepText}>{text}</Text>
      {hint ? <Text style={styles.stepHint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 12, paddingBottom: 8, backgroundColor: colors.bg,
  },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontFamily: font.semibold, color: colors.text },

  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  dateBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border,
  },
  dateLabelWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.card,
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colors.border,
    minWidth: 170, justifyContent: 'center',
  },
  dateLabel: { fontSize: 14, fontFamily: font.bold, color: colors.text },

  stepRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 },
  stepNum: {
    width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  stepNumText: { fontSize: 12, fontFamily: font.bold, color: colors.primary },
  stepText: { fontSize: 15, fontFamily: font.bold, color: colors.text, flex: 1 },
  stepHint: { fontFamily: font.regular, fontSize: 12, color: colors.muted },

  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catTile: {
    width: '23%', flexGrow: 1, maxWidth: '25%', alignItems: 'center', paddingVertical: 10,
    borderRadius: 16, borderWidth: 1.5, borderColor: 'transparent',
  },
  catAdd: { borderStyle: 'dashed', borderColor: colors.primary + '66' },
  addCircle: {
    width: 38, height: 38, borderRadius: 15, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center',
  },
  catName: { fontSize: 12, fontFamily: font.semibold, color: colors.text, marginTop: 6 },

  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.bg,
    borderRadius: 12, paddingHorizontal: 12,
  },
  searchInput: { fontFamily: font.regular, flex: 1, paddingVertical: 11, fontSize: 15, color: colors.text, outlineWidth: 0, outlineStyle: 'none' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
  },
  chipNew: { borderColor: colors.primary, borderStyle: 'dashed', backgroundColor: colors.primarySoft },
  chipText: { fontSize: 14, color: colors.text, fontFamily: font.medium },
  hint: { fontFamily: font.regular, fontSize: 12, color: colors.muted, marginTop: 8 },
  itemScroll: { marginTop: 10, marginHorizontal: -16 },
  itemScrollContent: { paddingHorizontal: 16 },
  itemRow: { flexDirection: 'row', gap: 8 },

  amountRow: { flexDirection: 'row', gap: 10, alignItems: 'stretch' },
  amountBox: {
    flex: 1, flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: 14,
    paddingHorizontal: 14,
  },
  taka: { fontSize: 22, fontFamily: font.semibold, marginRight: 6 },
  amountInput: { flex: 1, fontSize: 26, fontFamily: font.bold, color: colors.text, paddingVertical: 10, outlineWidth: 0, outlineStyle: 'none', minWidth: 0 },
  addLineBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16, borderRadius: 14,
    backgroundColor: colors.primarySoft,
  },
  addLineText: { color: colors.primary, fontFamily: font.bold, fontSize: 15 },

  listTitle: { fontSize: 13, fontFamily: font.bold, color: colors.sub, marginBottom: 6 },
  line: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 12 },
  lineTitle: { fontSize: 15, fontFamily: font.semibold, color: colors.text },
  lineSub: { fontFamily: font.regular, fontSize: 12, color: colors.sub, marginTop: 1 },
  lineAmount: { fontSize: 15, fontFamily: font.bold },

  footer: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12,
    backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, ...shadow,
  },
  totalLabel: { fontFamily: font.regular, fontSize: 12, color: colors.sub },
  totalValue: { fontSize: 22, fontFamily: font.bold },
  totalMixed: { fontFamily: font.regular, fontSize: 11, color: colors.sub },
  submit: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 22, paddingVertical: 14,
    borderRadius: 16,
  },
  submitText: { color: '#fff', fontFamily: font.bold, fontSize: 16 },
});
