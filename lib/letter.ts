import { PDFDocument, rgb, setCharacterSpacing, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

export const COMPANY = "IntelloByte Tech Solutions";

export type Letter = {
  student_name: string;
  email: string;
  department: string;
  role_title: string;
  description: string;
  issue_date: string; // all dates are yyyy-mm-dd
  start_date: string;
  end_date: string;
};

/* ---------- dates ---------- */

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Same day n months later, clamped to month end (31 Jan + 1 month = 28 Feb). */
export function addMonths(date: string, n: number): string {
  const d = utc(date), day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return iso(d);
}

const addDays = (date: string, n: number) => iso(new Date(+utc(date) + n * 864e5));
const daysBetween = (a: string, b: string) => Math.round((+utc(b) - +utc(a)) / 864e5);
const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

export function duration(start: string, end: string): string {
  // "1 Oct to 31 Dec" and "15 Oct to 15 Jan" are both spoken of as 3 months.
  for (let n = 1; n <= 60; n++) {
    const anniversary = addMonths(start, n);
    if (end === anniversary || addDays(end, 1) === anniversary) return plural(n, "month");
  }
  let months = 0;
  while (addMonths(start, months + 1) <= end) months++;
  const days = daysBetween(addMonths(start, months), end) + (months ? 0 : 1);
  if (months) return `${plural(months, "month")} and ${plural(days, "day")}`;
  return days % 7 === 0 ? plural(days / 7, "week") : plural(days, "day");
}

export const longDate = (d: string) =>
  utc(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const slashDate = (d: string) => d.split("-").reverse().join("/");

/** Local calendar date, not UTC (which is still "yesterday" until 5:30 am in India). */
export const today = () => new Date().toLocaleDateString("en-CA");

/* ---------- stipend ---------- */

/** The letter's stipend sentence for "5000", "Rs. 5,000 per month", "performance based" or "" (not mentioned). Undefined if unreadable. */
export function stipendLine(value: string): string | undefined {
  const s = value.trim().toLowerCase();
  if (["", "-", "none", "not mentioned"].includes(s)) return "";
  if (/^performance([ -]?based)?( stipend)?$/.test(s))
    return "You will be eligible for a performance-based stipend during your internship, depending on the quality of your work.";
  const hit = s.match(/^(?:₹|rs\.?|inr)?\s*(\d{1,7}|\d{1,3}(?:,\d{2,3})+)(?:\.0+)?\s*(?:\/-)?\s*(?:(?:per|a|\/)\s*month|monthly)?$/);
  const amount = Number(hit?.[1].replaceAll(",", ""));
  return amount ? `You will receive a stipend of ₹${amount.toLocaleString("en-IN")} per month during your internship.` : undefined;
}

/** Adds the sentence as the description's last paragraph, so it is saved and reprinted with the letter. */
export const withStipend = (description: string, line = "") =>
  // A missing or too short description stays as it is, so problems() still reports it.
  line && description.trim().length >= 20 ? `${description.trim()}\n${line}` : description;

/* ---------- validation ---------- */

const isDate = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s);

export function problems(l: Letter): string[] {
  const out: string[] = [];
  if (!l.student_name.trim()) out.push("Enter the student's name");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(l.email.trim())) out.push("Enter a valid email address");
  if (!l.role_title.trim()) out.push("Choose a role");
  else if (l.description.trim().length < 20) out.push("Add a role description");
  else if (l.description.length > 2000) out.push("Shorten the role description");
  if (!isDate(l.issue_date)) out.push("Choose the letter date");
  if (!isDate(l.start_date)) out.push("Choose the start date");
  if (!isDate(l.end_date)) out.push("Choose the end date");
  else if (isDate(l.start_date) && l.end_date <= l.start_date) out.push("End date must be after the start date");
  return out;
}

/* ---------- layout: one function feeds both the screen preview and the PDF ---------- */

export type Fonts = { regular: PDFFont; bold: PDFFont };
export type Line = { text: string; x: number; y: number; size: number; spacing: number; bold?: boolean };

// Measured from the original letter, in PDF points. PAGE is an exact A4 sheet.
export const PAGE = { x: 0.11, y: 8.01, width: 595.28, height: 841.89 };
const LEFT = 52.91, BODY_TOP = 568.24, BODY_BOTTOM = 173, SIZE = 15.59, LEADING = 19.508 / 15.59;
// The original uses a commercial Times that runs a little wider than Tinos; this letter-spacing (in em) makes up for it.
const TRACKING = 0.018, WIDTH = 496;

export const position = (title: string) => (/\bintern\b/i.test(title) ? title.trim() : `${title.trim()} Intern`);

const paragraphs = (l: Letter) => [
  `We are pleased to offer you the position of ${position(l.role_title)} at ${COMPANY}.`,
  `Your internship will be for a period of ${duration(l.start_date, l.end_date)}, from ${longDate(l.start_date)} to ${longDate(l.end_date)}.`,
  ...l.description.split(/\n+/).map((p) => p.trim()).filter(Boolean),
  `We look forward to having you as part of ${COMPANY} and wish you a successful and valuable internship experience.`,
];

type Word = { text: string; width: number }; // width in em, tracking included

const measure = (text: string, font: PDFFont): Word[] =>
  text.split(/\s+/).map((w) => ({ text: w, width: font.widthOfTextAtSize(w, 1) + w.length * TRACKING }));

function wrap(words: Word[], space: number, max: number): string[] {
  const lines: string[] = [];
  let line = "", width = 0;
  for (const w of words) {
    if (line && width + space + w.width > max) {
      lines.push(line);
      line = w.text;
      width = w.width;
    } else {
      width += (line ? space : 0) + w.width;
      line = line ? `${line} ${w.text}` : w.text;
    }
  }
  return [...lines, line];
}

const plain = (text: string, x: number, y: number, size: number): Line => ({ text, x, y, size, spacing: size * TRACKING });

/** Throws a readable Error when the letter cannot be drawn. */
export function layout(l: Letter, fonts: Fonts): Line[] {
  const known = new Set(fonts.regular.getCharacterSet());
  const bad = [...new Set(`${l.student_name}${l.role_title}${l.description}`)].filter((c) => !/\s/.test(c) && !known.has(c.codePointAt(0)!));
  if (bad.length) throw new Error(`These characters cannot be printed in the letter: ${bad.join(" ")}. Please use English letters.`);

  const greeting = `Dear ${l.student_name.trim().replace(/\s+/g, " ")},`;
  const greetingSize = Math.min(16.42, (16.42 * WIDTH) / fonts.bold.widthOfTextAtSize(greeting, 16.42));

  // Same size as the original; longer text shrinks gently so it always stays on one page.
  const blocks = paragraphs(l).map((p) => measure(p, fonts.regular));
  const space = fonts.regular.widthOfTextAtSize(" ", 1) + TRACKING;
  for (let size = SIZE; size >= 10.5; size -= 0.25) {
    const lead = size * LEADING;
    const body: Line[] = [];
    let y = BODY_TOP;
    for (const block of blocks) {
      for (const text of wrap(block, space, WIDTH / size)) {
        body.push(plain(text, LEFT, y, size));
        y -= lead;
      }
      y -= lead;
    }
    if (body[body.length - 1].y < BODY_BOTTOM) continue;
    return [
      plain(`Date: ${slashDate(l.issue_date)}`, 426.84, 702.96, 15.17),
      { text: greeting, x: LEFT, y: 609.76, size: greetingSize, spacing: 0, bold: true },
      ...body,
      plain("Sincerely,", LEFT, 139.08, SIZE),
      plain(COMPANY, LEFT, 100.06, SIZE),
    ];
  }
  throw new Error("The role description is too long for one A4 page. Please shorten it.");
}

/* ---------- PDF ---------- */

export type Assets = { letterhead: ArrayBuffer | Uint8Array; regular: ArrayBuffer | Uint8Array; bold: ArrayBuffer | Uint8Array };

export async function embedFonts(doc: PDFDocument, a: Assets): Promise<Fonts> {
  doc.registerFontkit(fontkit);
  // Never pass subset: true. pdf-lib then drops glyphs from this font, leaving blanks in the printed letter.
  // The font files are already trimmed to Latin letters, so each PDF stays small.
  return { regular: await doc.embedFont(a.regular), bold: await doc.embedFont(a.bold) };
}

export async function createPdf(l: Letter, a: Assets): Promise<Uint8Array> {
  const doc = await PDFDocument.load(a.letterhead);
  const fonts = await embedFonts(doc, a);
  const page = doc.getPage(0);
  for (const { text, x, y, size, spacing, bold } of layout(l, fonts)) {
    page.pushOperators(setCharacterSpacing(spacing));
    page.drawText(text, { x, y, size, font: bold ? fonts.bold : fonts.regular, color: rgb(0, 0, 0) });
  }
  doc.setTitle(`Internship Offer Letter - ${l.student_name.trim()}`);
  doc.setAuthor(COMPANY);
  return doc.save();
}

export const fileName = (l: Letter) =>
  `${l.student_name.trim().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "") || "Student"}_Internship_Letter.pdf`;
