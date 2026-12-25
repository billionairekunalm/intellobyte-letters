"use client";
import { useState } from "react";
import { parseCsv, toRows, type Row } from "../lib/bulk.ts";
import { download, getKit, message, saveLetters } from "../lib/client.ts";
import { addMonths, createPdf, fileName, layout, problems, stipendLine, today, withStipend, type Letter } from "../lib/letter.ts";
import { findRole, type Role } from "../lib/roles.ts";

const SAMPLE =
  "Name,Email,Role,Start Date,End Date,Stipend\r\n" +
  "Asha Rao,asha@example.com,Software Developer,15/10/2026,15/01/2027,5000\r\n" +
  "Rohan Mehta,rohan@example.com,PCB Design Engineer,15/10/2026,15/01/2027,Performance based\r\n";

export default function Bulk({ roles }: { roles: Role[] }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [d, setD] = useState(() => ({ role: "", stipend: "", start: today(), end: addMonths(today(), 3), issue: today() }));
  const [note, setNote] = useState<{ text: string; bad?: boolean }>();
  const [progress, setProgress] = useState("");

  async function read(file?: File) {
    if (!file) return;
    setNote(undefined);
    setRows([]);
    try {
      let cells: unknown[][];
      if (/\.xlsx$/i.test(file.name)) cells = await (await import("read-excel-file/browser")).readSheet(file);
      else if (/\.(csv|tsv|txt)$/i.test(file.name)) cells = parseCsv(await file.text());
      else throw new Error("Please upload an Excel (.xlsx) or CSV file.");
      const found = toRows(cells);
      if (!found.length) throw new Error("No students were found below the column names.");
      setRows(found);
    } catch (e) {
      setNote({ text: message(e), bad: true });
    }
  }

  const items = rows.map((r) => {
    const title = r.role || d.role, role = title ? findRole(roles, title) : undefined;
    const line = stipendLine(r.stipend || d.stipend);
    const letter: Letter = {
      student_name: r.name.trim().replace(/\s+/g, " "), email: r.email.trim(),
      department: role?.department ?? "", role_title: role?.title ?? "", description: withStipend(role?.description ?? "", line),
      issue_date: d.issue, start_date: r.start || d.start, end_date: r.end || d.end,
    };
    const issues = problems(letter).map((p) => (p === "Choose a role" && title ? `No role called “${title}”` : p));
    if (line === undefined) issues.push("Stipend must be a monthly amount, “Performance based” or “None”");
    return { letter, issues };
  });
  const ready = items.filter((i) => !i.issues.length).map((i) => i.letter);

  const edit = (i: number, k: keyof Row, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  async function generate() {
    setNote(undefined);
    setProgress("Starting…");
    try {
      const { assets, fonts } = await getKit();
      for (const l of ready) {
        try { layout(l, fonts); } catch (e) { throw new Error(`${l.student_name}: ${message(e)}`); }
      }
      const zip = new (await import("jszip")).default();
      for (const [i, l] of ready.entries()) {
        setProgress(`Letter ${i + 1} of ${ready.length}…`);
        let name = fileName(l);
        for (let n = 2; zip.file(name); n++) name = fileName(l).replace(".pdf", `_${n}.pdf`);
        zip.file(name, await createPdf(l, assets));
      }
      const blob = await zip.generateAsync({ type: "blob" });
      await saveLetters(ready);
      download(blob, `Internship_Letters_${today()}.zip`, "application/zip");
      const left = rows.filter((_, i) => items[i].issues.length);
      setRows(left); // finished rows leave the table, so pressing again cannot duplicate them
      setNote({ text: `${ready.length} letters downloaded and saved in History.${left.length ? ` ${left.length} still to fix below.` : ""}` });
    } catch (e) {
      setNote({ text: message(e), bad: true });
    }
    setProgress("");
  }

  return (
    <section className="card wide">
      <h1>Upload many students</h1>
      <p className="hint">
        Use an Excel or CSV file with Name and Email columns. Role, Start Date, End Date and Stipend are optional: blank cells use the choices below. For Stipend, write a monthly amount, Performance based or None.{" "}
        <button className="link" onClick={() => download("﻿" + SAMPLE, "students-sample.csv", "text/csv")}>Download a sample file</button>
      </p>
      <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); read(e.dataTransfer.files[0]); }}>
        Choose a file or drop it here
        <input type="file" accept=".xlsx,.csv,.tsv,.txt" onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      <datalist id="all-roles">{roles.map((r) => <option key={r.title} value={r.title}>{r.department}</option>)}</datalist>
      <datalist id="stipends"><option value="Performance based" /><option value="None" /></datalist>
      <div className="five">
        <label>Role if blank<input list="all-roles" value={d.role} onChange={(e) => setD({ ...d, role: e.target.value })} placeholder="Type to search" /></label>
        <label>From if blank<input type="date" value={d.start} onChange={(e) => setD({ ...d, start: e.target.value })} /></label>
        <label>To if blank<input type="date" value={d.end} onChange={(e) => setD({ ...d, end: e.target.value })} /></label>
        <label>Stipend if blank<input list="stipends" maxLength={40} value={d.stipend} onChange={(e) => setD({ ...d, stipend: e.target.value })} placeholder="Not mentioned" /></label>
        <label>Letter date<input type="date" value={d.issue} onChange={(e) => setD({ ...d, issue: e.target.value })} /></label>
      </div>
      {note && <p className={note.bad ? "notice bad" : "notice"} role="status">{note.text}</p>}
      {rows.length > 0 && (
        <>
          <div className="scroll">
            <table>
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>From</th><th>To</th><th>Stipend</th><th>Status</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td><input aria-label="Name" maxLength={100} value={r.name} onChange={(e) => edit(i, "name", e.target.value)} /></td>
                    <td><input aria-label="Email" value={r.email} onChange={(e) => edit(i, "email", e.target.value)} /></td>
                    <td><input aria-label="Role" list="all-roles" value={r.role} placeholder={d.role} onChange={(e) => edit(i, "role", e.target.value)} /></td>
                    <td><input aria-label="From" type="date" value={r.start || d.start} onChange={(e) => edit(i, "start", e.target.value)} /></td>
                    <td><input aria-label="To" type="date" value={r.end || d.end} onChange={(e) => edit(i, "end", e.target.value)} /></td>
                    <td><input aria-label="Stipend" list="stipends" maxLength={40} value={r.stipend} placeholder={d.stipend || "Not mentioned"} onChange={(e) => edit(i, "stipend", e.target.value)} /></td>
                    <td className={items[i].issues.length ? "err" : "ok"}>{items[i].issues.join(". ") || "Ready"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="primary" disabled={!ready.length || !!progress} onClick={generate}>
            {progress || `Generate ${ready.length} letter${ready.length === 1 ? "" : "s"}`}
          </button>
        </>
      )}
    </section>
  );
}
