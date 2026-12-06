/* Pure, cent-based calculations. Legacy records retain every field and row. */
export const GOAL = 100000;
export const MILESTONES = [1000, 10000, 25000, 50000, 75000, GOAL];
export const CHALLENGES = [
  {
    id: "pantry",
    icon: "↗",
    title: "The pantry lunch",
    tag: "Today · Try $8",
    amount: 8,
    description:
      "Make one lunch with food you already have. Move what you actually avoided spending into savings.",
  },
  {
    id: "pause",
    icon: "◷",
    title: "The 24-hour pause",
    tag: "One day · Try $15",
    amount: 15,
    description:
      "Leave a nonessential purchase in your cart for a day. Still happy without it? Save the amount you would have spent.",
  },
  {
    id: "subscription",
    icon: "✳",
    title: "Find one quiet money leak",
    tag: "15 minutes · Try $10",
    amount: 10,
    description:
      "Review your subscriptions. Cancel one you no longer use, then save the money when the next charge would have been due.",
  },
  {
    id: "roundup",
    icon: "＋",
    title: "Your first tiny transfer",
    tag: "2 minutes · Try $1",
    amount: 1,
    description:
      "Put $1 in a separate savings pot. That is a real start. Only log it here after you have moved it.",
  },
];
export const defaults = () => ({
  start: 0,
  monthly: 100,
  expenses: 1300,
  debt: 0,
  buffer: 1,
  rate: 7,
  years: 30,
  done: {},
  log: [],
  updated: null,
});
export function merge(data) {
  const s = { ...defaults(), ...(data || {}) };
  // Unknown fields, legacy labels, blank rows and completed steps are retained.
  s.log = Array.isArray(s.log) ? s.log.map((r) => ({ ...r })) : [];
  s.done = { ...s.done };
  return s;
}
export function cents(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}
export function parseAmount(value, { zero = false } = {}) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(String(value).trim()))
    throw new Error("Enter an amount with up to two decimal places.");
  const n = cents(value);
  if ((!zero && n <= 0) || n < 0 || n > 100000000)
    throw new Error(
      zero
        ? "Enter an amount from $0 to $1,000,000."
        : "Enter an amount from $0.01 to $1,000,000.",
    );
  return n;
}
export const balance = (s) =>
  cents(s.start) + s.log.reduce((n, r) => n + cents(r.add), 0);
export const money = (n) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(n / 100);
export function today(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function validDate(value) {
  const d = new Date(`${value}T12:00:00`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(+d) &&
    today(d) === value
  );
}
export function advance(date, cadence, times = 1) {
  const d = new Date(date);
  if (cadence === "monthly") {
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + times);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
  } else d.setDate(d.getDate() + (cadence === "fortnightly" ? 14 : 7) * times);
  return d;
}
export function plan(s) {
  const p = s.savingsPlan;
  return p && ["weekly", "fortnightly", "monthly"].includes(p.cadence)
    ? { ...p, amount: Math.max(0, cents(p.amount)) }
    : {
        amount: Math.max(0, cents(s.monthly)),
        cadence: "monthly",
        reason: "A little breathing room",
        day: today(),
      };
}
export const cadenceLabel = (c) =>
  ({ weekly: "week", fortnightly: "two weeks", monthly: "month" })[c];
export function forecast(s, now = new Date(), extra = 0) {
  const p = plan(s),
    remaining = Math.max(0, GOAL - balance(s)),
    amount = p.amount + extra;
  if (!remaining) return { count: 0, date: now, remaining, amount };
  if (amount <= 0) return { count: null, date: null, remaining, amount };
  const count = Math.ceil(remaining / amount);
  // Protect Date from overflow for extremely small plans.
  return {
    count,
    date: count > 12000 ? null : advance(now, p.cadence, count),
    remaining,
    amount,
  };
}
export function transaction(
  s,
  { index = null, type, amount, date, note, challenge = null },
) {
  const value = parseAmount(amount);
  if (!validDate(date) || date > today())
    throw new Error("Choose today or a past date.");
  if (!["deposit", "withdrawal"].includes(type))
    throw new Error("Choose a deposit or withdrawal.");
  const next = merge(s),
    signed = type === "withdrawal" ? -value : value;
  const old = index === null ? null : next.log[index];
  if (index !== null && !old)
    throw new Error("This entry no longer exists. Reopen your history.");
  if (balance(s) - cents(old?.add) + signed < 0)
    throw new Error(
      "This would make your savings negative. Check the amount or edit an earlier entry.",
    );
  const row = {
    ...old,
    id: old?.id || globalThis.crypto.randomUUID(),
    date,
    m:
      old?.m ||
      new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
      }),
    add: signed / 100,
    note: String(note || "")
      .trim()
      .slice(0, 120),
  };
  if (challenge) row.challenge = challenge;
  if (index === null) next.log.push(row);
  else next.log[index] = row;
  return next;
}
export function removeTransaction(s, index) {
  if (!s.log[index]) throw new Error("This entry no longer exists.");
  if (balance(s) - cents(s.log[index].add) < 0)
    throw new Error(
      "Removing this deposit would make savings negative. Edit the related withdrawal first.",
    );
  const next = merge(s);
  next.log.splice(index, 1);
  return next;
}
export function csv(s) {
  const quote = (v) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@\-\t\r]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  return (
    "Date or month,Note,Amount (USD)\r\n" +
    [
      ["Starting balance", "Saved before starting", s.start],
      ...s.log.map((r) => [r.date || r.m, r.note || "", r.add]),
    ]
      .map((r) => r.map(quote).join(","))
      .join("\r\n")
  );
}
