"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { download, getKit, message, saveLetters, supabase } from "../lib/client.ts";
import { addMonths, createPdf, fileName, layout, position, problems, stipendLine, today, withStipend, type Fonts, type Letter } from "../lib/letter.ts";
import type { Role } from "../lib/roles.ts";
import Preview from "./preview";
import RolePicker from "./role-picker";

const STIPENDS = { none: "Not mentioned", monthly: "Fixed per month", performance: "Performance based" };

type Note = { text: string; bad?: boolean; next?: boolean };

export default function Generator({ roles, refresh }: { roles: Role[]; refresh: () => Promise<void> }) {
  const [role, setRole] = useState<Role>({ department: "", sub: "", title: "", description: "" });
  const [f, setF] = useState(() => ({ student_name: "", email: "", issue_date: today(), start_date: today(), end_date: addMonths(today(), 3) }));
  const [stipend, setStipend] = useState({ kind: "none" as keyof typeof STIPENDS, amount: "" });
  const [fonts, setFonts] = useState<Fonts>();
  const [note, setNote] = useState<Note>();
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getKit().then((k) => setFonts(k.fonts), (e) => setNote({ text: message(e), bad: true }));
  }, []);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setF({ ...f, [k]: e.target.value });
    setNote(undefined);
  };
  const line = stipend.kind !== "monthly" ? stipendLine(stipend.kind) : /\d/.test(stipend.amount) ? stipendLine(stipend.amount) : undefined;
  const letter: Letter = { ...f, department: role.department, role_title: role.title, description: withStipend(role.description, line) };
  const missing = problems(letter);
  if (line === undefined) missing.push("Enter the monthly stipend as a number, like 5000");

  const view = useMemo(() => {
    if (!fonts) return { lines: [], error: "" };
    const datesOk = f.start_date && f.end_date > f.start_date;
    try {
      // Stand-in wording keeps the preview readable until every field is filled.
      const lines = layout({
        ...letter,
        student_name: f.student_name.trim() || "Student Name",
        role_title: role.title || "Your Chosen Role",
        description: withStipend(role.description || "The role description appears here once you choose a role.", line),
        issue_date: f.issue_date || today(),
        start_date: datesOk ? f.start_date : today(),
        end_date: datesOk ? f.end_date : addMonths(today(), 3),
      }, fonts);
      return { lines, error: "" };
    } catch (e) {
      return { lines: [], error: message(e) };
    }
  }, [fonts, f, role, line]);

  async function generate() {
    setTried(true);
    setNote(undefined);
    if (missing.length || view.error) return;
    setBusy(true);
    try {
      const clean = { ...letter, student_name: f.student_name.trim().replace(/\s+/g, " "), email: f.email.trim() };
      const pdf = await createPdf(clean, (await getKit()).assets);
      await saveLetters([clean]);
      download(pdf as BlobPart, fileName(clean), "application/pdf");
      setNote({ text: `Letter for ${clean.student_name} downloaded and saved in History.`, next: true });
      setTried(false);
    } catch (e) {
      setNote({ text: message(e), bad: true });
    }
    setBusy(false);
  }

  function next() {
    setF({ ...f, student_name: "", email: "" });
    setNote(undefined);
    nameRef.current?.focus();
  }

  async function saveRole() {
    const { error } = await supabase.from("custom_roles").upsert({ ...role, description: role.description.trim() }, { onConflict: "title" });
    if (error) return setNote({ text: `The role was not saved: ${error.message}`, bad: true });
    setRole({ ...role, description: role.description.trim() });
    await refresh();
    setNote({ text: `${role.title} is saved and will be used from now on.` });
  }
  const unsaved = role.description.trim().length >= 20 && roles.find((r) => r.title === role.title)?.description !== role.description;

  return (
    <div className="desk">
      <form className="card" noValidate onSubmit={(e) => { e.preventDefault(); generate(); }}>
        <h1>Create an internship letter</h1>
        <fieldset>
          <legend>Student</legend>
          <div className="two">
            <label>Full name<input ref={nameRef} value={f.student_name} onChange={set("student_name")} maxLength={100} autoComplete="off" /></label>
            <label>Email<input type="email" value={f.email} onChange={set("email")} maxLength={200} autoComplete="off" /></label>
          </div>
        </fieldset>
        <RolePicker roles={roles} value={role} pick={(r) => { setRole(r); setNote(undefined); }} />
        {role.title && (
          <details>
            <summary>Edit the description</summary>
            <textarea aria-label="Role description" rows={11} maxLength={2000} value={role.description} onChange={(e) => setRole({ ...role, description: e.target.value })} />
            {unsaved && <button type="button" onClick={saveRole}>Save {role.title} for future letters</button>}
          </details>
        )}
        <fieldset>
          <legend>Internship period</legend>
          <div className="two">
            <label>From<input type="date" value={f.start_date} onChange={set("start_date")} /></label>
            <label>To<input type="date" value={f.end_date} min={f.start_date} onChange={set("end_date")} /></label>
          </div>
          <div className="chips" role="group" aria-label="Set the length">
            {[1, 2, 3, 6, 12].map((n) => {
              const end = f.start_date && addMonths(f.start_date, n);
              return (
                <button type="button" key={n} disabled={!end} aria-pressed={!!end && f.end_date === end} onClick={() => setF({ ...f, end_date: end })}>
                  {n} {n === 1 ? "month" : "months"}
                </button>
              );
            })}
          </div>
          <label className="half">Letter date<input type="date" value={f.issue_date} onChange={set("issue_date")} /></label>
        </fieldset>
        <fieldset>
          <legend>Stipend</legend>
          <div className="chips" role="group" aria-label="Stipend in the letter">
            {(Object.keys(STIPENDS) as (keyof typeof STIPENDS)[]).map((kind) => (
              <button type="button" key={kind} aria-pressed={stipend.kind === kind} onClick={() => { setStipend({ ...stipend, kind }); setNote(undefined); }}>
                {STIPENDS[kind]}
              </button>
            ))}
          </div>
          {stipend.kind === "monthly" && (
            <label className="half">Amount per month (₹)
              <input inputMode="numeric" value={stipend.amount} maxLength={12} placeholder="5000" autoComplete="off" onChange={(e) => { setStipend({ ...stipend, amount: e.target.value }); setNote(undefined); }} />
            </label>
          )}
        </fieldset>
        {tried && missing.length > 0 && <ul className="notice bad" role="alert">{missing.map((m) => <li key={m}>{m}</li>)}</ul>}
        {view.error && <p className="notice bad" role="alert">{view.error}</p>}
        {note && (
          <p className={note.bad ? "notice bad" : "notice"} role="status">
            {note.text} {note.next && <button type="button" className="link" onClick={next}>Next student</button>}
          </p>
        )}
        <button className="primary" disabled={busy || !fonts}>{busy ? "Generating…" : "Generate letter"}</button>
      </form>
      <section aria-label="Preview" className="preview">
        <Preview lines={view.lines} />
        {role.title && <p className="hint">{position(role.title)}, A4</p>}
      </section>
    </div>
  );
}
