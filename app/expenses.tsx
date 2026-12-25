"use client";
import { useEffect, useState } from "react";
import { message, supabase } from "../lib/client.ts";
import { CATEGORIES, filterExpenses, monthName, periods, rupees, total, type Expense, type Filters, type Partner } from "../lib/expenses.ts";
import { longDate, today } from "../lib/letter.ts";
import { deleteExpense, dropShared, loadExpenses, receiptUrl, sharedReceipts } from "../lib/receipts.ts";
import ExpenseForm from "./expense-form";

type Open = { old?: Expense; shared?: { key: string; picture: Blob } };

const explain = (e: unknown) =>
  e && typeof e === "object" && "code" in e && e.code === "PGRST205"
    ? "The expense tracker is not switched on in Supabase yet. Run supabase/expenses.sql in the SQL Editor, then refresh this page."
    : message(e);

export default function Expenses() {
  const [partners, setPartners] = useState<Partner[]>();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [waiting, setWaiting] = useState<{ key: string; picture: Blob }[]>([]);
  const [open, setOpen] = useState<Open>();
  const [f, setF] = useState<Filters>({ period: today().slice(0, 7), from: "", to: "", paidBy: "", spentFor: "", category: "", query: "" });
  const [note, setNote] = useState<{ text: string; bad?: boolean }>();

  async function refresh() {
    const [people, list] = await Promise.all([supabase.from("partners").select("id, name").order("created_at"), loadExpenses()]);
    if (people.error) throw people.error;
    setPartners(people.data);
    setExpenses(list);
    return people.data as Partner[];
  }
  const fail = (e: unknown) => setNote({ text: explain(e), bad: true });

  useEffect(() => {
    Promise.all([refresh(), sharedReceipts()]).then(([people, shots]) => {
      setWaiting(shots);
      if (shots.length && people.length) setOpen({ shared: shots[0] });
    }).catch(fail);
  }, []);

  async function saved(text: string) {
    const key = open?.shared?.key;
    if (key) await dropShared(key);
    const left = waiting.filter((w) => w.key !== key);
    setWaiting(left);
    setOpen(key && left[0] ? { shared: left[0] } : undefined);
    setNote({ text });
    await refresh().catch(fail);
  }

  async function discard() {
    if (!confirm("Remove the shared screenshots without adding them?")) return;
    await Promise.all(waiting.map((w) => dropShared(w.key)));
    setWaiting([]);
  }

  async function savePartner(form: HTMLFormElement, id?: string) {
    const name = String(new FormData(form).get("name")).trim().replace(/\s+/g, " ");
    if (!name) return;
    const { error } = id ? await supabase.from("partners").update({ name }).eq("id", id) : await supabase.from("partners").insert({ name });
    if (error) return setNote({ text: error.code === "23505" ? `${name} is already in the list.` : message(error), bad: true });
    if (!id) form.reset();
    setNote({ text: `${name} is saved.` });
    await refresh().catch(fail);
  }

  async function remove(e: Expense) {
    if (!confirm(`Delete ${rupees(e.amount)} for ${e.reason}? This cannot be undone.`)) return;
    try {
      await deleteExpense(e);
      await refresh();
      setNote({ text: `${rupees(e.amount)} for ${e.reason} is deleted.` });
    } catch (error) { fail(error); }
  }

  async function view(e: Expense) {
    const tab = window.open("", "_blank"); // opened before waiting, or phones block it as a pop-up
    try {
      const url = await receiptUrl(e.receipt!);
      if (tab) tab.location.href = url;
      else window.location.href = url;
    } catch (error) { tab?.close(); fail(error); }
  }

  const alert = note && <p className={note.bad ? "notice bad" : "notice"} role="status">{note.text}</p>;
  if (!partners) return <section className="card wide"><h1>Expenses</h1>{alert ?? <p className="hint">Loading…</p>}</section>;

  const name = (id: string | null) => partners.find((p) => p.id === id)?.name ?? "";
  const shown = filterExpenses(expenses, f);
  const company = (l: Expense[]) => l.filter((e) => !e.personal_for), personal = (l: Expense[]) => l.filter((e) => e.personal_for);
  const { months, years } = periods(expenses, today());
  const set = (k: keyof Filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const byCategory = [...new Set(shown.map((e) => e.category))]
    .map((c) => ({ c, sum: total(shown.filter((e) => e.category === c)) })).sort((a, b) => b.sum - a.sum);

  const people = (
    <div className="people">
      {partners.map((p) => (
        <form key={p.id + p.name} onSubmit={(e) => { e.preventDefault(); savePartner(e.currentTarget, p.id); }}>
          <input name="name" aria-label={`Name of ${p.name}`} defaultValue={p.name} maxLength={60} required /><button>Rename</button>
        </form>
      ))}
      <form onSubmit={(e) => { e.preventDefault(); savePartner(e.currentTarget); }}>
        <input name="name" aria-label="New partner name" placeholder="Partner name" maxLength={60} required /><button>Add</button>
      </form>
    </div>
  );

  return (
    <section className="card wide">
      <div className="head">
        <h1>Expenses</h1>
        {partners.length > 0 && <button className="primary" onClick={() => { setNote(undefined); setOpen({}); }}>Add expense</button>}
      </div>
      {alert}
      {waiting.length > 0 && !open && (
        <p className="notice warn">
          {waiting.length} shared screenshot{waiting.length === 1 ? " is" : "s are"} waiting.{" "}
          {partners.length > 0 && <><button className="link" onClick={() => setOpen({ shared: waiting[0] })}>Add now</button>{" "}</>}
          <button className="link" onClick={discard}>Remove</button>
        </p>
      )}
      {!partners.length ? (
        <><p>First, add each partner who pays for things. You can also add “Company account”.</p>{people}</>
      ) : (
        <>
          <div className="filters">
            <label>Period
              <select value={f.period} onChange={set("period")}>
                <option value="">All time</option>
                <optgroup label="Month">{months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</optgroup>
                <optgroup label="Year">{years.map((y) => <option key={y}>{y}</option>)}</optgroup>
                <option value="custom">Choose dates</option>
              </select>
            </label>
            {f.period === "custom" && <><label>From<input type="date" value={f.from} onChange={set("from")} /></label><label>To<input type="date" value={f.to} min={f.from} onChange={set("to")} /></label></>}
            <label>Paid by
              <select value={f.paidBy} onChange={set("paidBy")}><option value="">Everyone</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </label>
            <label>For
              <select value={f.spentFor} onChange={set("spentFor")}>
                <option value="">Company and personal</option><option value="company">Company</option><option value="personal">All personal</option>
                {partners.map((p) => <option key={p.id} value={p.id}>{p.name}, personal</option>)}
              </select>
            </label>
            <label>Category
              <select value={f.category} onChange={set("category")}><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
            </label>
            <label>Search<input type="search" value={f.query} onChange={set("query")} placeholder="Reason or amount" /></label>
          </div>
          <dl className="totals">
            <div className="main"><dt>Total spent</dt><dd>{rupees(total(shown))}</dd><dd className="part">Company {rupees(total(company(shown)))}<br />Personal {rupees(total(personal(shown)))}</dd></div>
            {partners.map((p) => {
              const paid = shown.filter((e) => e.paid_by === p.id);
              return <div key={p.id}><dt>{p.name} paid</dt><dd>{rupees(total(paid))}</dd><dd className="part">Company {rupees(total(company(paid)))}<br />Personal {rupees(total(personal(paid)))}</dd></div>;
            })}
          </dl>
          {byCategory.length > 1 && (
            <details>
              <summary>Totals by category</summary>
              <table><tbody>{byCategory.map(({ c, sum }) => <tr key={c}><td>{c}</td><td className="sum">{rupees(sum)}</td></tr>)}</tbody></table>
            </details>
          )}
          <ul className="entries" aria-label="Expenses">
            {shown.map((e) => (
              <li key={e.id}>
                <div><b>{e.reason}</b><small>{longDate(e.spent_on)} · {e.category}</small><small>{name(e.paid_by)} paid, {e.personal_for ? `personal for ${name(e.personal_for)}` : "for the company"}</small></div>
                <b className="sum">{rupees(e.amount)}</b>
                <div className="actions">
                  {e.receipt && <button onClick={() => view(e)}>Screenshot</button>}
                  <button onClick={() => { setNote(undefined); setOpen({ old: e }); }} aria-label={`Edit ${e.reason}`}>Edit</button>
                  <button className="danger" onClick={() => remove(e)} aria-label={`Delete ${e.reason}`}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
          {!shown.length && <p className="hint">{expenses.length ? "No expenses match these filters." : "No expenses yet. Press Add expense to save the first one."}</p>}
          <details open={partners.length < 2}><summary>Partners</summary>{people}</details>
        </>
      )}
      {open && <ExpenseForm key={open.shared?.key ?? open.old?.id ?? "new"} partners={partners} expenses={expenses} old={open.old} shared={open.shared?.picture} close={() => setOpen(undefined)} saved={saved} />}
    </section>
  );
}
