import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  merge,
  parseAmount,
  balance,
  transaction,
  removeTransaction,
  forecast,
  advance,
  csv,
  today,
  validDate,
  plan,
} from "../planner/core.js";
const date = today();
test("legacy fields and monthly rows survive without mutation", () => {
  const old = {
    start: 25,
    monthly: 42,
    expenses: 1300,
    done: { "1-2": true },
    log: [
      { m: "Dec 2026", add: 10.25 },
      { m: "Jan 2027", add: "" },
    ],
    custom: { yes: true },
  };
  const s = merge(old);
  assert.equal(balance(s), 3525);
  assert.deepEqual(s.log, old.log);
  assert.deepEqual(s.custom, old.custom);
  assert.equal(plan(s).amount, 4200);
  s.log[0].add = 1;
  assert.equal(old.log[0].add, 10.25);
});
test("money uses cents and rejects malformed, negative, infinite and excessive amounts", () => {
  assert.equal(parseAmount("0.01"), 1);
  assert.equal(parseAmount("1000.99"), 100099);
  assert.equal(parseAmount("0", { zero: true }), 0);
  for (const n of [
    "-2",
    "0",
    "1.001",
    "1e3",
    "1abc",
    "Infinity",
    "1,000",
    "1000001",
    "",
  ])
    assert.throws(() => parseAmount(n));
});
test("deposits and withdrawals are precise and keep original records", () => {
  let s = merge({ start: 0.1 });
  s = transaction(s, {
    type: "deposit",
    amount: ".2".replace(".", "0."),
    date,
    note: "Lunch",
  });
  assert.equal(balance(s), 30);
  s = transaction(s, {
    type: "withdrawal",
    amount: "0.29",
    date,
    note: "Used it",
  });
  assert.equal(balance(s), 1);
  assert.equal(s.log[1].add, -0.29);
});
test("withdrawal and edits cannot produce a negative balance", () => {
  const s = merge({
    start: 0,
    log: [
      { m: "Old", add: 20 },
      { m: "Used", add: -15 },
    ],
  });
  assert.throws(() =>
    transaction(s, { type: "withdrawal", amount: "6", date }),
  );
  assert.throws(() =>
    transaction(s, { index: 0, type: "deposit", amount: "14", date }),
  );
  assert.throws(() => removeTransaction(s, 0));
  assert.equal(balance(removeTransaction(s, 1)), 2000);
});
test("edits retain legacy labels and extension fields", () => {
  const s = merge({
    start: 10,
    log: [{ m: "My custom label", add: 4, extra: "keep" }],
  });
  const next = transaction(s, {
    index: 0,
    type: "deposit",
    amount: "12.45",
    date,
    note: "edit",
  });
  assert.equal(next.log[0].m, "My custom label");
  assert.equal(next.log[0].extra, "keep");
  assert.equal(balance(next), 2245);
  assert.equal(s.log[0].add, 4);
});
test("calendar validation rejects impossible dates and future transactions", () => {
  assert.equal(validDate("2026-02-30"), false);
  assert.equal(validDate("2028-02-29"), true);
  assert.throws(() =>
    transaction(defaults(), {
      type: "deposit",
      amount: "5",
      date: "2099-01-01",
    }),
  );
});
test("forecast handles zero, completed, partial, weekly and fortnightly plans", () => {
  const now = new Date(2026, 0, 1, 12);
  assert.equal(forecast(merge({ monthly: 0 }), now).count, null);
  assert.equal(forecast(merge({ start: 1200 }), now).count, 0);
  let s = merge({ start: 100, savingsPlan: { cadence: "weekly", amount: 25 } });
  assert.equal(forecast(s, now).count, 36);
  assert.equal(today(forecast(s, now).date), "2026-09-10");
  s.savingsPlan.cadence = "fortnightly";
  assert.equal(today(forecast(s, now).date), "2027-05-20");
  assert.equal(forecast(s, now, 500).count, 30);
});
test("month end and leap year forecasts clamp dates without spilling months", () => {
  assert.equal(
    today(advance(new Date(2027, 0, 31, 12), "monthly")),
    "2027-02-28",
  );
  assert.equal(
    today(advance(new Date(2028, 0, 31, 12), "monthly")),
    "2028-02-29",
  );
  assert.equal(
    today(advance(new Date(2027, 0, 31, 12), "monthly", 2)),
    "2027-03-31",
  );
});
test("very small plans cannot create an invalid Date", () => {
  const f = forecast(merge({ monthly: 0.01 }));
  assert.equal(f.count, 100000);
  assert.equal(f.date, null);
});
test("CSV includes starting money, escapes quotes and neutralizes spreadsheet formulas", () => {
  const out = csv(
    merge({
      start: 10,
      log: [{ m: "=SUM(A1)", note: 'a, "quote"\nline', add: 5 }],
    }),
  );
  assert.match(out, /Starting balance/);
  assert.match(out, /'=SUM/);
  assert.match(out, /"a, ""quote""\nline"/);
});
