import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, shadow, font } from './theme';
import { money, txTitle } from './utils';

export function CategoryIcon({ cat, size = 38 }) {
  const color = cat?.color ?? colors.muted;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 3,
        backgroundColor: color + '1A',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={cat?.icon ?? 'pricetag'} size={size * 0.5} color={color} />
    </View>
  );
}

export function Switcher({ label, onPrev, onNext, light }) {
  const fg = light ? '#fff' : colors.text;
  return (
    <View style={styles.switcher}>
      <Pressable onPress={onPrev} hitSlop={12} style={styles.switchBtn}>
        <Ionicons name="chevron-back" size={18} color={fg} />
      </Pressable>
      <Text style={[styles.switchLabel, { color: fg }]}>{label}</Text>
      <Pressable onPress={onNext} hitSlop={12} style={styles.switchBtn}>
        <Ionicons name="chevron-forward" size={18} color={fg} />
      </Pressable>
    </View>
  );
}

export function Segmented({ options, value, onChange }) {
  return (
    <View style={styles.segment}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[styles.segmentItem, active && styles.segmentActive]}
          >
            <Text
              numberOfLines={1}
              style={[styles.segmentText, active && { color: o.color ?? colors.text, fontFamily: font.semibold }]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function TxRow({ tx, cat, onPress, onLongPress }) {
  const isIncome = tx.kind === 'income';
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} style={({ pressed }) => [styles.txRow, pressed && { opacity: 0.6 }]}>
      <CategoryIcon cat={cat} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={styles.txTitle} numberOfLines={1}>{txTitle(tx, cat)}</Text>
        <Text style={styles.txSub}>{cat?.name ?? '—'}</Text>
      </View>
      <Text style={[styles.txAmount, { color: isIncome ? colors.income : colors.expense }]}>
        {isIncome ? '+' : '-'}{money(tx.amount)}
      </Text>
    </Pressable>
  );
}

export function Card({ style, children }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function EmptyState({ icon = 'receipt-outline', title, text }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={26} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {text ? <Text style={styles.emptyText}>{text}</Text> : null}
    </View>
  );
}

// Simple text-input dialog (Alert.prompt does not exist on Android).
export function PromptModal({ visible, title, placeholder, onSubmit, onCancel, initialValue = '', submitLabel = 'যোগ করুন' }) {
  const [value, setValue] = useState('');
  useEffect(() => {
    if (visible) setValue(initialValue);
  }, [visible, initialValue]);
  const submit = () => {
    if (value.trim()) onSubmit(value.trim());
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable style={styles.dialog} onPress={() => {}}>
          <Text style={styles.dialogTitle}>{title}</Text>
          <TextInput
            autoFocus
            value={value}
            onChangeText={setValue}
            placeholder={placeholder}
            placeholderTextColor={colors.muted}
            style={styles.dialogInput}
            onSubmitEditing={submit}
            returnKeyType="done"
          />
          <View style={styles.dialogActions}>
            <Pressable onPress={onCancel} style={styles.dialogBtn}>
              <Text style={{ color: colors.sub, fontFamily: font.semibold }}>বাতিল</Text>
            </Pressable>
            <Pressable onPress={submit} style={[styles.dialogBtn, styles.dialogBtnPrimary]}>
              <Text style={{ color: '#fff', fontFamily: font.bold }}>{submitLabel}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  switcher: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  switchBtn: { padding: 6 },
  switchLabel: { fontSize: 15, fontFamily: font.semibold, minWidth: 130, textAlign: 'center' },

  segment: {
    flexDirection: 'row',
    backgroundColor: '#ECEEF3',
    borderRadius: 12,
    padding: 3,
  },
  segmentItem: { flex: 1, paddingVertical: 6, borderRadius: 9, alignItems: 'center' },
  segmentActive: { backgroundColor: colors.card, boxShadow: '0px 1px 2px rgba(16, 24, 40, 0.10)' },
  segmentText: { fontFamily: font.medium, color: colors.sub, fontSize: 14 },

  card: { backgroundColor: colors.card, borderRadius: 16, padding: 16, ...shadow },

  txRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  txTitle: { fontSize: 15, fontFamily: font.medium, color: colors.text },
  txSub: { fontFamily: font.regular, fontSize: 12, color: colors.muted },
  txAmount: { fontSize: 15, fontFamily: font.semibold },

  empty: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 30 },
  emptyIcon: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primarySoft,
    alignItems: 'center', justifyContent: 'center', marginBottom: 12,
  },
  emptyTitle: { fontSize: 15, fontFamily: font.semibold, color: colors.text },
  emptyText: { fontFamily: font.regular, fontSize: 13, color: colors.muted, textAlign: 'center', marginTop: 2 },

  backdrop: { flex: 1, backgroundColor: 'rgba(15,20,35,0.45)', justifyContent: 'center', padding: 28 },
  dialog: { backgroundColor: colors.card, borderRadius: 18, padding: 20 },
  dialogTitle: { fontSize: 17, fontFamily: font.semibold, color: colors.text, marginBottom: 12 },
  dialogInput: {
    fontFamily: font.regular, borderWidth: 1, borderColor: colors.border, borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 11, fontSize: 16, color: colors.text, outlineWidth: 0, outlineStyle: 'none',
  },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 16, gap: 8 },
  dialogBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  dialogBtnPrimary: { backgroundColor: colors.primary },
});
