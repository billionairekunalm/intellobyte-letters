import { test } from "node:test";
import assert from "node:assert/strict";
import { filterExpenses, parseAmount, periods, rupees, total, type Expense, type Filters } from "./expenses.ts";
import { cleanScan } from "./scan.ts";

const e = (amount: number, spent_on: string, paid_by: string, personal_for: string | null = null, reason = "x", category = "Food"): Expense =>
  ({ id: "", amount, spent_on, paid_by, personal_for, reason, category, receipt: null });
const all: Filters = { period: "", from: "", to: "", paidBy: "", spentFor: "", category: "", query: "" };

test("amounts", () => {
  for (const [s, n] of [["500", 500], ["1,250.50", 1250.5], ["₹ 1,00,000", 100000], ["Rs. 75", 75]] as const) assert.equal(parseAmount(s), n, s);
  for (const s of ["", "0", "-5", "5k", "1,5", "12.345", "500 600"]) assert.equal(parseAmount(s), undefined, s);
  assert.equal(total([e(0.1, "", ""), e(0.2, "", "")]), 0.3);
  assert.equal(rupees(100000), "₹1,00,000");
  assert.equal(rupees(1250.5), "₹1,250.50");
});

test("filters", () => {
  const list = [e(10, "2026-12-25", "a"), e(20, "2026-11-30", "b", "a"), e(40, "2025-12-31", "a", "b", "Laptop repair", "Other")];
  const sum = (f: Partial<Filters>) => total(filterExpenses(list, { ...all, ...f }));
  assert.equal(sum({}), 70);
  assert.equal(sum({ period: "2026" }), 30);
  assert.equal(sum({ period: "2026-12" }), 10);
  assert.equal(sum({ period: "custom", from: "2025-12-31", to: "2026-11-30" }), 60);
  assert.equal(sum({ period: "custom", to: "2025-12-31" }), 40);
  assert.equal(sum({ paidBy: "a" }), 50);
  assert.equal(sum({ spentFor: "company" }), 10);
  assert.equal(sum({ spentFor: "personal" }), 60);
  assert.equal(sum({ spentFor: "a" }), 20);
  assert.equal(sum({ category: "Other", query: "LAPTOP" }), 40);
  assert.deepEqual(periods(list, "2027-01-02"), { months: ["2027-01", "2026-12", "2026-11", "2025-12"], years: ["2027", "2026", "2025"] });
});

test("screenshot answers", () => {
  const good = { amount: 1250.5, date: "2026-12-25", paid_to: "Ramesh Kumar", note: "Laptop repair", category: "Other", status: "successful" };
  assert.deepEqual(cleanScan(good, "2026-12-25"), { amount: 1250.5, spent_on: "2026-12-25", reason: "Laptop repair (Ramesh Kumar)", category: "Other", unpaid: false });
  assert.equal(cleanScan({ ...good, note: null }, "2026-12-25").reason, "Paid to Ramesh Kumar");
  assert.equal(cleanScan({ ...good, status: "failed" }, "2026-12-25").unpaid, true);
  for (const bad of [null, "x", {}, { amount: "500", date: "2026-02-31", category: "Yachts" }, { amount: -5, date: "2027-01-01" }])
    assert.deepEqual(cleanScan(bad, "2026-12-25"), { amount: undefined, spent_on: undefined, reason: undefined, category: undefined, unpaid: false });
});
