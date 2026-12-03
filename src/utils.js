import { Alert, Platform } from 'react-native';

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// 150000 -> "1,50,000" (Bangladeshi/Indian grouping)
function group(n) {
  const s = String(n);
  if (s.length <= 3) return s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

export function money(n, { sign = false } = {}) {
  const v = Math.round(Math.abs(Number(n) || 0));
  const prefix = n < 0 ? '-' : sign && n > 0 ? '+' : '';
  return `${prefix}৳${group(v)}`;
}

export const MONTHS = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
];
const WEEKDAYS = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহস্পতি', 'শুক্র', 'শনি'];

const pad = (n) => String(n).padStart(2, '0');

// Dates are stored as plain "YYYY-MM-DD" strings, so no timezone surprises.
export const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const dayKey = (d) => `${monthKey(d)}-${pad(d.getDate())}`;
export const todayKey = () => dayKey(new Date());
export const thisMonthKey = () => monthKey(new Date());

const parseDay = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function shiftDay(key, delta) {
  const d = parseDay(key);
  d.setDate(d.getDate() + delta);
  return dayKey(d);
}

export function shiftMonth(key, delta) {
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1));
}

export function monthLabel(key) {
  const [y, m] = key.split('-');
  return `${MONTHS[Number(m) - 1]} ${y}`;
}

export function dayLabel(key) {
  if (key === todayKey()) return 'আজ';
  if (key === shiftDay(todayKey(), -1)) return 'গতকাল';
  const d = parseDay(key);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${WEEKDAYS[d.getDay()]}বার`;
}

export const txTitle = (tx, cat) =>
  tx.items && tx.items.length ? tx.items.join(', ') : cat?.name ?? 'অজানা';

export function totals(list) {
  let income = 0;
  let expense = 0;
  for (const t of list) {
    if (t.kind === 'income') income += t.amount;
    else expense += t.amount;
  }
  return { income, expense, balance: income - expense };
}

// Simple message box that also works in the browser.
export function notify(title, message) {
  if (Platform.OS === 'web') {
    window.alert(message ? `${title}\n\n${message}` : title);
    return;
  }
  Alert.alert(title, message);
}

// Yes/No question that also works in the browser. Resolves to true or false.
export function confirm(title, message, yes = 'মুছুন') {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(message ? `${title}\n${message}` : title));
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'না', style: 'cancel', onPress: () => resolve(false) },
      { text: yes, style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  );
}
