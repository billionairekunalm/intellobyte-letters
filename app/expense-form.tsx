"use client";
import { useEffect, useRef, useState } from "react";
import { message } from "../lib/client.ts";
import { CATEGORIES, parseAmount, rupees, type Expense, type Partner } from "../lib/expenses.ts";
import { today } from "../lib/letter.ts";
import { saveExpense, scanReceipt } from "../lib/receipts.ts";

const PAYER = "last-payer"; // this phone's usual payer, so it is one tap less

export default function ExpenseForm({ partners, expenses, old, shared, close, saved }: {
  partners: Partner[]; expenses: Expense[]; old?: Expense; shared?: Blob; close: () => void; saved: (e: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [picture, setPicture] = useState(shared);
  const [f, setF] = useState(() => {
    const last = localStorage.getItem(PAYER);
    return {
      amount: old ? String(old.amount) : "", spent_on: old?.spent_on ?? today(), reason: old?.reason ?? "", category: old?.category ?? "Other",
      paid_by: old?.paid_by ?? partners.find((p) => p.id === last)?.id ?? "", personal_for: old?.personal_for ?? null,
    };
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
    dialog.current?.querySelector<HTMLInputElement>(".money")?.focus();
  }, []);
  const [scan, setScan] = useState<{ text: string; warn?: boolean }>();
  const typed = useRef(new Set<string>()); // the screenshot never overwrites what the person entered
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const next = picture && URL.createObjectURL(picture);
    setUrl(next);
    const stop = new AbortController();
    if (picture && !old) read(picture, stop.signal);
    return () => { stop.abort(); if (next) URL.revokeObjectURL(next); };
  }, [picture]);

  async function read(picture: Blob, signal: AbortSignal) {
    setScan({ text: "Reading the screenshot… You can start typing too." });
    try {
      const { unpaid, amount, ...found } = await scanReceipt(picture, signal);
      if (signal.aborted) return;
      const values = Object.entries({ ...found, amount: amount && String(amount) }).filter(([k, v]) => v && !typed.current.has(k));
      setF((now) => ({ ...now, ...Object.fromEntries(values) }));
      if (unpaid) setScan({ text: "This screenshot says the payment failed or is still pending. Check before saving.", warn: true });
      else if (amount) setScan({ text: "Filled from the screenshot. Please check the amount before saving." });
      else setScan({ text: "The amount was not clear in this screenshot. Please type it.", warn: true });
    } catch (e) {
      if (!signal.aborted) setScan({ text: `${message(e)} Please type the details.`, warn: true });
    }
  }

  const set = (change: Partial<typeof f>) => {
    Object.keys(change).forEach((k) => typed.current.add(k));
    setF((now) => ({ ...now, ...change }));
    setError("");
  };
  const amount = parseAmount(f.amount);
  const twin = !old && amount && expenses.find((e) => e.amount === amount && e.spent_on === f.spent_on && e.paid_by === f.paid_by);

  async function save() {
    if (!amount) return setError("Enter the amount, like 500 or 1,250.50");
    if (!f.reason.trim()) return setError("Write what the payment was for");
    if (!f.paid_by) return setError("Choose who paid");
    if (!f.spent_on) return setError("Choose the date");
    setBusy(true);
    try {
      await saveExpense({ ...f, amount, reason: f.reason.trim(), receipt: old?.receipt ?? null }, picture, old);
      localStorage.setItem(PAYER, f.paid_by);
      saved(`${rupees(amount)} for ${f.reason.trim()} is saved.`);
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }

  const choice = (label: string, on: boolean, change: Partial<typeof f>) =>
    <button type="button" key={label} aria-pressed={on} onClick={() => set(change)}>{label}</button>;

  return (
    <dialog ref={dialog} className="card" aria-labelledby="expense-title" onCancel={(e) => { e.preventDefault(); if (!busy) close(); }}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <h1 id="expense-title">{old ? "Edit expense" : "Add an expense"}</h1>
        {url && <a href={url} target="_blank" rel="noreferrer"><img className="shot" src={url} alt="Payment screenshot, opens full size" /></a>}
        <label>{picture ? "Screenshot attached. Choose a file only to change it" : old?.receipt ? "Screenshot saved. Choose a file only to change it" : "Payment screenshot (optional)"}
          <input type="file" accept="image/*" onChange={(e) => setPicture(e.target.files?.[0] ?? picture)} />
        </label>
        {scan && <p className={scan.warn ? "notice warn" : "notice"} role="status">{scan.text}</p>}
        <div className="two">
          <label>Amount (₹)<input className="money" inputMode="decimal" value={f.amount} maxLength={14} placeholder="500" autoComplete="off" onChange={(e) => set({ amount: e.target.value })} /></label>
          <label>Date<input type="date" value={f.spent_on} onChange={(e) => set({ spent_on: e.target.value })} /></label>
        </div>
        <label>What was it for?<input value={f.reason} maxLength={300} placeholder="Laptop repair" onChange={(e) => set({ reason: e.target.value })} /></label>
        <label>Category
          <select value={f.category} onChange={(e) => set({ category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        </label>
        <fieldset>
          <legend>Who paid?</legend>
          <div className="chips">{partners.map((p) => choice(p.name, f.paid_by === p.id, { paid_by: p.id }))}</div>
        </fieldset>
        <fieldset>
          <legend>For whom?</legend>
          <div className="chips">
            {choice("Company", !f.personal_for, { personal_for: null })}
            {partners.map((p) => choice(`${p.name}, personal`, f.personal_for === p.id, { personal_for: p.id }))}
          </div>
        </fieldset>
        {twin && <p className="notice warn" role="status">You already have {rupees(twin.amount)} on this date: “{twin.reason}”. Save only if this is a different payment.</p>}
        {error && <p className="notice bad" role="alert">{error}</p>}
        <div className="chips">
          <button className="primary" disabled={busy}>{busy ? "Saving…" : "Save expense"}</button>
          <button type="button" disabled={busy} onClick={close}>Cancel</button>
        </div>
      </form>
    </dialog>
  );
}
