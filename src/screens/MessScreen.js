import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useData } from '../store';
import { colors, shadow, font } from '../theme';
import { confirm, dayLabel, money, monthLabel, notify, shiftDay, shiftMonth, todayKey } from '../utils';
import { Card, CategoryIcon, EmptyState, PromptModal, Segmented, Switcher } from '../components';
import { DEFAULT_MESS, MESS_CATEGORIES, downloadMessReport, messCatMap, messSummary } from '../mess';

const AVATAR_COLORS = ['#4F46E5', '#0891B2', '#D97706', '#DB2777', '#059669', '#7C3AED'];

// addSignal: a number App bumps when the big + button is pressed on this tab.
export default function MessScreen({ month, setMonth, addSignal }) {
  const insets = useSafeAreaInsets();
  const { data, deleteMessEntry, renameMessMember, addMessMember, removeMessMember } = useData();
  const mess = data.mess ?? DEFAULT_MESS;
  const { members } = mess;

  const [filter, setFilter] = useState('all'); // 'all' | memberId
  const [form, setForm] = useState(null); // null | { entry?: existing entry }
  const [renaming, setRenaming] = useState(null); // member being renamed
  const [addingMember, setAddingMember] = useState(false);
  const [busy, setBusy] = useState(false);

  // Open the add form when the + button is pressed (but not on first mount).
  const lastSignal = useRef(addSignal);
  useEffect(() => {
    if (addSignal !== lastSignal.current) {
      lastSignal.current = addSignal;
      setForm({});
    }
  }, [addSignal]);

  const monthEntries = useMemo(
    () =>
      mess.entries
        .filter((e) => e.date.startsWith(month))
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    [mess.entries, month],
  );
  const summary = useMemo(() => messSummary(monthEntries, members), [monthEntries, members]);
  const nameOf = Object.fromEntries(members.map((m) => [m.id, m.name]));
  const colorOf = Object.fromEntries(members.map((m, i) => [m.id, AVATAR_COLORS[i % AVATAR_COLORS.length]]));
  const shown = filter === 'all' ? monthEntries : monthEntries.filter((e) => e.memberId === filter);
  const shownTotal = shown.reduce((sum, e) => sum + e.amount, 0);
  const countOf = {};
  for (const e of monthEntries) countOf[e.memberId] = (countOf[e.memberId] || 0) + 1;

  const download = async () => {
    if (!monthEntries.length) return notify('এই মাসে কোনো খরচ নেই');
    setBusy(true);
    try {
      await downloadMessReport(month, monthEntries, members);
    } catch (e) {
      notify('ডাউনলোড হয়নি', String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  };

  const askDelete = async (e) => {
    const ok = await confirm('মুছে ফেলবেন?', `${e.note || messCatMap[e.categoryId]?.name} — ${money(e.amount)}`);
    if (ok) deleteMessEntry(e.id);
  };

  const askRemoveMember = async (m) => {
    if (mess.entries.some((e) => e.memberId === m.id)) return notify('মুছা যাবে না', `${m.name}-এর নামে খরচ আছে।`);
    if (members.length <= 2) return notify('মুছা যাবে না', 'অন্তত ২ জন লাগবে।');
    if (await confirm(`${m.name}-কে বাদ দেবেন?`)) {
      removeMessMember(m.id);
      if (filter === m.id) setFilter('all');
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, padding: 16, paddingBottom: 28, gap: 12 }}>
        {/* Header */}
        <View style={styles.titleRow}>
          <Text style={styles.title}>মেস</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <IconButton icon="person-add-outline" onPress={() => setAddingMember(true)} />
            <IconButton icon="download-outline" onPress={download} loading={busy} />
          </View>
        </View>

        <Switcher label={monthLabel(month)} onPrev={() => setMonth(shiftMonth(month, -1))} onNext={() => setMonth(shiftMonth(month, 1))} />

        {/* Total + members */}
        <Card style={{ padding: 0 }}>
          <View style={styles.totalRow}>
            <View>
              <Text style={styles.caption}>মোট খরচ</Text>
              <Text style={styles.total}>{money(summary.total)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.caption}>জনপ্রতি</Text>
              <Text style={styles.share}>{money(summary.share)}</Text>
            </View>
          </View>

          {summary.people.map((p) => {
            const gets = p.balance > 0.5;
            const owes = p.balance < -0.5;
            return (
              <Pressable
                key={p.id}
                onPress={() => setRenaming(p)}
                onLongPress={() => askRemoveMember(p)}
                style={({ pressed }) => [styles.memberRow, pressed && { backgroundColor: colors.bg }]}
              >
                <Avatar name={p.name} color={colorOf[p.id]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.memberName} numberOfLines={1}>{p.name}</Text>
                  {summary.total > 0 && (
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: gets ? colors.incomeSoft : owes ? colors.expenseSoft : colors.bg },
                      ]}
                    >
                      <Text style={[styles.statusText, { color: gets ? colors.income : owes ? colors.expense : colors.sub }]}>
                        {gets ? `পাবে ${money(p.balance)}` : owes ? `দেবে ${money(-p.balance)}` : 'সমান'}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.caption}>মোট খরচ</Text>
                  <Text style={styles.memberPaid}>{money(p.paid)}</Text>
                  <Text style={styles.memberSub}>{countOf[p.id] || 0}টি এন্ট্রি</Text>
                </View>
              </Pressable>
            );
          })}

          {/* Category share bar */}
          {summary.total > 0 && (
            <View style={styles.catWrap}>
              <View style={styles.stack}>
                {summary.categories.map((c) => (
                  <View key={c.id} style={{ flex: c.amount, backgroundColor: messCatMap[c.id]?.color ?? colors.muted }} />
                ))}
              </View>
              <View style={styles.legend}>
                {summary.categories.map((c) => (
                  <View key={c.id} style={styles.legendItem}>
                    <View style={[styles.dot, { backgroundColor: messCatMap[c.id]?.color ?? colors.muted }]} />
                    <Text style={styles.legendText}>
                      {messCatMap[c.id]?.name ?? c.id} {money(c.amount)}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </Card>

        {/* Month-end settlement */}
        {summary.settlements.map((t, i) => (
          <View key={i} style={styles.settle}>
            <Text style={styles.settleText} numberOfLines={1}>
              <Text style={styles.settleName}>{t.from.name}</Text>
              {'  →  '}
              <Text style={styles.settleName}>{t.to.name}</Text>
            </Text>
            <Text style={styles.settleAmt}>{money(t.amount)}</Text>
          </View>
        ))}

        {/* Entries */}
        <Text style={styles.sectionTitle}>খরচের তালিকা</Text>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[{ value: 'all', label: 'সবাই' }, ...members.map((m) => ({ value: m.id, label: m.name }))]}
        />
        {shown.length > 0 && (
          <View style={styles.filterTotal}>
            <Text style={styles.filterTotalLabel}>
              {filter === 'all' ? 'সবার' : `${nameOf[filter]}-এর`} মোট খরচ · {shown.length}টি
            </Text>
            <Text style={styles.filterTotalValue}>{money(shownTotal)}</Text>
          </View>
        )}

        {shown.length === 0 ? (
          <Card>
            <EmptyState icon="receipt-outline" title="কোনো খরচ নেই" text="+ বাটনে চাপ দিয়ে খরচ লিখুন" />
          </Card>
        ) : (
          <Card style={{ paddingVertical: 2, paddingHorizontal: 14 }}>
            {shown.map((e, i) => {
              const c = messCatMap[e.categoryId];
              return (
                <Pressable
                  key={e.id}
                  onPress={() => setForm({ entry: e })}
                  onLongPress={() => askDelete(e)}
                  style={({ pressed }) => [styles.entry, i > 0 && styles.entryBorder, pressed && { opacity: 0.6 }]}
                >
                  <CategoryIcon cat={c} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={styles.entryTitle} numberOfLines={1}>{e.note || c?.name}</Text>
                    <Text style={styles.entrySub} numberOfLines={1}>
                      {nameOf[e.memberId] ?? '?'} · {dayLabel(e.date)}
                    </Text>
                  </View>
                  <Text style={styles.entryAmt}>{money(e.amount)}</Text>
                </Pressable>
              );
            })}
          </Card>
        )}
      </ScrollView>

      {form && <EntryForm entry={form.entry} members={members} onClose={() => setForm(null)} />}

      <PromptModal
        visible={!!renaming}
        title="নাম পরিবর্তন"
        placeholder="যেমন: রহিম"
        initialValue={renaming?.name ?? ''}
        submitLabel="সেভ"
        onCancel={() => setRenaming(null)}
        onSubmit={(name) => {
          renameMessMember(renaming.id, name);
          setRenaming(null);
        }}
      />
      <PromptModal
        visible={addingMember}
        title="নতুন সদস্য"
        placeholder="নাম"
        onCancel={() => setAddingMember(false)}
        onSubmit={(name) => {
          addMessMember(name);
          setAddingMember(false);
        }}
      />
    </View>
  );
}

function IconButton({ icon, onPress, loading }) {
  return (
    <Pressable onPress={onPress} disabled={loading} hitSlop={6} style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.6 }]}>
      {loading ? <ActivityIndicator size="small" color={colors.text} /> : <Ionicons name={icon} size={19} color={colors.text} />}
    </Pressable>
  );
}

function Avatar({ name, color }) {
  return (
    <View style={[styles.avatar, { backgroundColor: color + '1A' }]}>
      <Text style={[styles.avatarText, { color }]}>{name.trim().charAt(0) || '?'}</Text>
    </View>
  );
}

// Add or edit one mess expense.
function EntryForm({ entry, members, onClose }) {
  const insets = useSafeAreaInsets();
  const { addMessEntry, updateMessEntry, deleteMessEntry } = useData();
  const editing = !!entry;

  const [memberId, setMemberId] = useState(entry?.memberId ?? members[0]?.id);
  const [categoryId, setCategoryId] = useState(entry?.categoryId ?? 'bazar');
  const [note, setNote] = useState(entry?.note ?? '');
  const [amount, setAmount] = useState(entry ? String(entry.amount) : '');
  const [date, setDate] = useState(entry?.date ?? todayKey());

  const amt = parseFloat(amount.replace(/,/g, '')) || 0;

  const save = () => {
    if (!memberId) return notify('কে খরচ করেছে বাছুন');
    if (!(amt > 0)) return notify('টাকার পরিমাণ লিখুন');
    const value = { memberId, categoryId, note: note.trim(), amount: amt, date };
    if (editing) updateMessEntry(entry.id, value);
    else addMessEntry(value);
    onClose();
  };

  const remove = async () => {
    if (await confirm('মুছে ফেলবেন?', `${entry.note || messCatMap[entry.categoryId]?.name} — ${money(entry.amount)}`)) {
      deleteMessEntry(entry.id);
      onClose();
    }
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
        <View style={[styles.formHeader, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={onClose} hitSlop={12} style={styles.headerBtn}>
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.formTitle}>{editing ? 'খরচ এডিট' : 'মেসের খরচ'}</Text>
          {editing ? (
            <Pressable onPress={remove} hitSlop={12} style={styles.headerBtn}>
              <Ionicons name="trash-outline" size={20} color={colors.expense} />
            </Pressable>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
          {/* Amount first: it is what people type most */}
          <Card style={styles.amountCard}>
            <Text style={styles.taka}>৳</Text>
            <TextInput
              autoFocus={!editing}
              value={amount}
              onChangeText={(t) => setAmount(t.replace(/[^0-9.]/g, ''))}
              placeholder="0"
              placeholderTextColor={colors.muted}
              keyboardType="decimal-pad"
              style={styles.amountInput}
              onSubmitEditing={save}
            />
          </Card>

          <Card>
            <Text style={styles.label}>কে দিয়েছে</Text>
            <View style={styles.pickRow}>
              {members.map((m) => {
                const active = m.id === memberId;
                return (
                  <Pressable key={m.id} onPress={() => setMemberId(m.id)} style={[styles.pick, active && styles.pickActive]}>
                    <Text style={[styles.pickText, active && { color: colors.primary }]} numberOfLines={1}>{m.name}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { marginTop: 16 }]}>ধরন</Text>
            <View style={styles.pickRow}>
              {MESS_CATEGORIES.map((c) => {
                const active = c.id === categoryId;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setCategoryId(c.id)}
                    style={[styles.catChip, active && { borderColor: c.color, backgroundColor: c.color + '14' }]}
                  >
                    <Ionicons name={c.icon} size={14} color={active ? c.color : colors.sub} />
                    <Text style={[styles.catChipText, active && { color: c.color }]}>{c.name}</Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="বিবরণ (ঐচ্ছিক)"
              placeholderTextColor={colors.muted}
              style={styles.noteInput}
            />
          </Card>

          <View style={styles.dateRow}>
            <Pressable onPress={() => setDate(shiftDay(date, -1))} hitSlop={10} style={styles.dateBtn}>
              <Ionicons name="chevron-back" size={16} color={colors.text} />
            </Pressable>
            <View style={styles.dateLabelWrap}>
              <Ionicons name="calendar-outline" size={15} color={colors.sub} />
              <Text style={styles.dateLabel}>{dayLabel(date)}</Text>
            </View>
            <Pressable
              onPress={() => date < todayKey() && setDate(shiftDay(date, 1))}
              hitSlop={10}
              style={[styles.dateBtn, date >= todayKey() && { opacity: 0.3 }]}
            >
              <Ionicons name="chevron-forward" size={16} color={colors.text} />
            </Pressable>
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <Pressable onPress={save} style={({ pressed }) => [styles.saveBtn, pressed && { opacity: 0.85 }]}>
            <Text style={styles.saveText}>{editing ? 'আপডেট করুন' : 'সেভ করুন'}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: font.bold, fontSize: 22, color: colors.text },
  iconButton: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center', ...shadow,
  },

  totalRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end',
    padding: 16, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  caption: { fontFamily: font.regular, fontSize: 12, color: colors.sub },
  total: { fontFamily: font.bold, fontSize: 28, color: colors.text, lineHeight: 38 },
  share: { fontFamily: font.semibold, fontSize: 17, color: colors.text },

  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: font.semibold, fontSize: 15 },
  memberName: { fontFamily: font.medium, fontSize: 15, color: colors.text },
  memberSub: { fontFamily: font.regular, fontSize: 11, color: colors.muted },
  memberPaid: { fontFamily: font.bold, fontSize: 18, color: colors.text, lineHeight: 24 },
  statusPill: { alignSelf: 'flex-start', marginTop: 3, paddingHorizontal: 8, paddingVertical: 1, borderRadius: 8 },
  statusText: { fontFamily: font.semibold, fontSize: 12 },
  filterTotal: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 4,
  },
  filterTotalLabel: { fontFamily: font.regular, fontSize: 13, color: colors.sub },
  filterTotalValue: { fontFamily: font.bold, fontSize: 16, color: colors.text },

  catWrap: { paddingHorizontal: 16, paddingBottom: 14, paddingTop: 6 },
  stack: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', gap: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 2, marginTop: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  legendText: { fontFamily: font.regular, fontSize: 12, color: colors.sub },

  settle: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10,
    backgroundColor: colors.primarySoft, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12,
  },
  settleText: { flex: 1, fontFamily: font.regular, fontSize: 14, color: colors.primaryDark },
  settleName: { fontFamily: font.semibold },
  settleAmt: { fontFamily: font.bold, fontSize: 16, color: colors.primary },

  sectionTitle: { fontFamily: font.semibold, fontSize: 16, color: colors.text, marginTop: 6 },
  entry: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  entryBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  entryTitle: { fontFamily: font.medium, fontSize: 15, color: colors.text },
  entrySub: { fontFamily: font.regular, fontSize: 12, color: colors.muted },
  entryAmt: { fontFamily: font.semibold, fontSize: 15, color: colors.text },

  formHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 12, paddingBottom: 6,
  },
  headerBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  formTitle: { fontFamily: font.semibold, fontSize: 17, color: colors.text },

  amountCard: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 20 },
  taka: { fontFamily: font.semibold, fontSize: 28, color: colors.muted, marginRight: 8 },
  amountInput: {
    flex: 1, minWidth: 0, fontFamily: font.bold, fontSize: 34, color: colors.text,
    paddingVertical: 0, outlineWidth: 0, outlineStyle: 'none',
  },

  label: { fontFamily: font.medium, fontSize: 13, color: colors.sub, marginBottom: 8 },
  pickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pick: {
    flexGrow: 1, flexBasis: '40%', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
  },
  pickActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  pickText: { fontFamily: font.medium, fontSize: 15, color: colors.text },
  catChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
  },
  catChipText: { fontFamily: font.medium, fontSize: 14, color: colors.text },
  noteInput: {
    fontFamily: font.regular, marginTop: 16, backgroundColor: colors.bg, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, color: colors.text, outlineWidth: 0, outlineStyle: 'none',
  },

  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  dateBtn: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card,
    alignItems: 'center', justifyContent: 'center', ...shadow,
  },
  dateLabelWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.card,
    paddingHorizontal: 16, paddingVertical: 6, borderRadius: 17, minWidth: 160, justifyContent: 'center', ...shadow,
  },
  dateLabel: { fontFamily: font.medium, fontSize: 14, color: colors.text },

  footer: { paddingHorizontal: 16, paddingTop: 10, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border },
  saveBtn: { alignItems: 'center', justifyContent: 'center', paddingVertical: 13, borderRadius: 12, backgroundColor: colors.primary },
  saveText: { fontFamily: font.semibold, color: '#fff', fontSize: 16 },
});
