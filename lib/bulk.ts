export type Row = { name: string; email: string; role: string; stipend: string; start: string; end: string };

/** Comma or tab separated, with quoted cells. */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, "");
  const first = text.split("\n", 1)[0];
  const sep = first.includes("\t") ? "\t" : first.includes(";") && !first.includes(",") ? ";" : ",";
  const rows: string[][] = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], row = rows[rows.length - 1];
    if (quoted) {
      if (c !== '"') row[row.length - 1] += c;
      else if (text[i + 1] === '"') row[row.length - 1] += text[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === sep) row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  return rows;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Accepts Excel dates, 15/10/2026 (day first), 2026-10-15 and 15 October 2026. Returns "" if unreadable. */
export function parseDate(value: unknown): string {
  if (value instanceof Date) return isNaN(+value) ? "" : value.toISOString().slice(0, 10);
  const s = String(value ?? "").trim();
  let y = 0, m = 0, d = 0, hit: RegExpMatchArray | null;
  if ((hit = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) [y, m, d] = [+hit[1], +hit[2], +hit[3]];
  else if ((hit = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) [d, m, y] = [+hit[1], +hit[2], +hit[3]];
  else if ((hit = s.match(/^(\d{1,2})(?:st|nd|rd|th)?[ -]([a-z]{3})[a-z]*[ ,-]+(\d{4})$/i)))
    [d, m, y] = [+hit[1], MONTHS.indexOf(hit[2].toLowerCase()) + 1, +hit[3]];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (!y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return "";
  return date.toISOString().slice(0, 10);
}

const COLUMNS: Record<keyof Row, RegExp> = {
  email: /mail/i,
  stipend: /stipend/i, // before "end", which "stipend" also contains
  role: /role|position|domain|designation|profile/i,
  start: /start|from|join/i,
  end: /end|\bto\b|till|until/i,
  name: /name|student|candidate/i,
};

/** Turns sheet cells into rows. The first non-empty line must hold the column names. */
export function toRows(cells: unknown[][]): Row[] {
  const filled = cells.filter((r) => r.some((c) => String(c ?? "").trim()));
  const head = (filled[0] ?? []).map((c) => String(c ?? ""));
  const at = {} as Record<keyof Row, number>;
  const taken = new Set<number>();
  for (const k of Object.keys(COLUMNS) as (keyof Row)[]) {
    at[k] = head.findIndex((h, i) => !taken.has(i) && COLUMNS[k].test(h));
    if (at[k] >= 0) taken.add(at[k]);
  }
  if (at.name < 0 || at.email < 0) throw new Error('The first row must have column names, including "Name" and "Email".');
  return filled.slice(1).map((r) => {
    const text = (k: keyof Row) => (at[k] < 0 ? "" : String(r[at[k]] ?? "").trim());
    // An unreadable date is kept as typed so it is flagged, never silently replaced by the default.
    const date = (k: keyof Row) => (at[k] < 0 ? "" : parseDate(r[at[k]]) || text(k));
    return { name: text("name"), email: text("email"), role: text("role"), stipend: text("stipend"), start: date("start"), end: date("end") };
  });
}
