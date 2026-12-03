import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { monthLabel } from './utils';

/*
  Shared mess (মেস) account. Lives inside the app data as:

  mess: {
    members: [{ id, name }],
    entries: [{ id, memberId, categoryId, note, amount, date: 'YYYY-MM-DD', createdAt }]
  }

  Every entry is money one member paid for the whole mess. At month end the total
  is split equally; whoever paid more than their share gets the difference back.
*/

export const MESS_CATEGORIES = [
  { id: 'bazar', name: 'বাজার', icon: 'cart', color: '#F59E0B' },
  { id: 'rent', name: 'ভাড়া', icon: 'home', color: '#3B82F6' },
  { id: 'bill', name: 'বিল', icon: 'flash', color: '#EF4444' },
  { id: 'maid', name: 'বুয়া', icon: 'person', color: '#8B5CF6' },
  { id: 'other', name: 'অন্যান্য', icon: 'pricetag', color: '#10B981' },
];
export const messCatMap = Object.fromEntries(MESS_CATEGORIES.map((c) => [c.id, c]));

export const DEFAULT_MESS = {
  members: [
    { id: 'm1', name: 'সদস্য ১' },
    { id: 'm2', name: 'সদস্য ২' },
  ],
  entries: [],
};

const round2 = (n) => Math.round(n * 100) / 100;

// Totals for a list of entries (normally one month).
export function messSummary(entries, members) {
  const paid = Object.fromEntries(members.map((m) => [m.id, 0]));
  const byCat = {};
  let total = 0;
  for (const e of entries) {
    total += e.amount;
    paid[e.memberId] = (paid[e.memberId] || 0) + e.amount;
    byCat[e.categoryId] = (byCat[e.categoryId] || 0) + e.amount;
  }
  const share = members.length ? total / members.length : 0;
  const people = members.map((m) => ({
    ...m,
    paid: paid[m.id] || 0,
    balance: round2((paid[m.id] || 0) - share), // + gets money back, - owes
  }));

  // Who pays whom: match the biggest debtor with the biggest creditor until even.
  const debtors = people.filter((p) => p.balance < -0.5).map((p) => ({ ...p, left: -p.balance }));
  const creditors = people.filter((p) => p.balance > 0.5).map((p) => ({ ...p, left: p.balance }));
  debtors.sort((a, b) => b.left - a.left);
  creditors.sort((a, b) => b.left - a.left);
  const settlements = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amt = Math.min(debtors[i].left, creditors[j].left);
    settlements.push({ from: debtors[i], to: creditors[j], amount: round2(amt) });
    debtors[i].left -= amt;
    creditors[j].left -= amt;
    if (debtors[i].left < 0.5) i++;
    if (creditors[j].left < 0.5) j++;
  }

  const categories = Object.entries(byCat)
    .map(([id, amount]) => ({ id, amount }))
    .sort((a, b) => b.amount - a.amount);

  return { total, share, people, settlements, categories };
}

const csvCell = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// A month's mess report as CSV (opens in Excel / Google Sheets).
export function buildMessCsv(month, entries, members) {
  const nameOf = Object.fromEntries(members.map((m) => [m.id, m.name]));
  const s = messSummary(entries, members);
  const rows = [
    [`মেসের হিসাব — ${monthLabel(month)}`],
    [],
    ['তারিখ', 'কে খরচ করেছে', 'ধরন', 'বিবরণ', 'টাকা'],
    ...[...entries]
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
      .map((e) => [e.date, nameOf[e.memberId] ?? '?', messCatMap[e.categoryId]?.name ?? '', e.note ?? '', e.amount]),
    [],
    ['মোট খরচ', '', '', '', s.total],
    [`জনপ্রতি ভাগ (${members.length} জন)`, '', '', '', round2(s.share)],
    [],
    ['সদস্য', 'দিয়েছে', 'ভাগ', 'পাবে (+) / দেবে (-)'],
    ...s.people.map((p) => [p.name, p.paid, round2(s.share), p.balance]),
    [],
    ['ধরন অনুযায়ী'],
    ...s.categories.map((c) => [messCatMap[c.id]?.name ?? c.id, c.amount]),
    [],
    ['মাস শেষের লেনদেন'],
    ...(s.settlements.length
      ? s.settlements.map((t) => [`${t.from.name} দেবে ${t.to.name}-কে`, t.amount])
      : [['সবাই সমান — কাউকে কিছু দিতে হবে না']]),
  ];
  // BOM so Excel shows Bangla correctly.
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}

// Phone: share sheet (save / WhatsApp / Drive). Web: downloads the file.
export async function downloadMessReport(month, entries, members) {
  const csv = buildMessCsv(month, entries, members);
  const name = `mess-hisab-${month}.csv`;

  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(csv);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'মেসের হিসাব সেভ করুন' });
}
