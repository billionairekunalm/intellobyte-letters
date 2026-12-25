import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { ROLES, findRole, searchRoles, sameRole } from "./roles.ts";
import { addMonths, createPdf, duration, embedFonts, fileName, layout, problems, stipendLine, withStipend, type Letter } from "./letter.ts";
import { parseCsv, parseDate, toRows } from "./bulk.ts";

const assets = {
  letterhead: readFileSync("public/letter/letterhead.pdf"),
  regular: readFileSync("public/fonts/Tinos-Regular.ttf"),
  bold: readFileSync("public/fonts/Tinos-Bold.ttf"),
};
const letter = (title: string, extra: Partial<Letter> = {}): Letter => {
  const r = findRole(ROLES, title)!;
  return {
    student_name: "Asha Rao", email: "a@example.com", department: r.department, role_title: r.title, description: r.description,
    issue_date: "2026-10-15", start_date: "2026-10-15", end_date: "2027-01-15", ...extra,
  };
};

test("sample letter wraps line for line like the original", async () => {
  const fonts = await embedFonts(await PDFDocument.create(), assets);
  assert.deepEqual(layout(letter("Product and Design"), fonts).map((l) => l.text), [
    "Date: 15/10/2026",
    "Dear Asha Rao,",
    "We are pleased to offer you the position of Product and Design Intern at",
    "IntelloByte Tech Solutions.",
    "Your internship will be for a period of 3 months, from 15 October 2026 to",
    "15 January 2027.",
    "This internship will provide you with practical exposure to product",
    "development, UI/UX design, product research, wireframing, prototyping,",
    "user experience optimization, design systems, and product strategy.",
    "You will assist in researching user needs, planning product features,",
    "creating wireframes and interactive prototypes, designing intuitive user",
    "interfaces, improving user experiences, and maintaining design consistency",
    "across digital products. You will also collaborate with developers,",
    "marketing teams, and other stakeholders to define product requirements,",
    "prioritize improvements, evaluate user feedback, and contribute to the",
    "development of innovative and user-friendly digital solutions.",
    "We look forward to having you as part of IntelloByte Tech Solutions and",
    "wish you a successful and valuable internship experience.",
    "Sincerely,",
    "IntelloByte Tech Solutions",
  ]);
  if (process.env.OUT) writeFileSync(process.env.OUT, await createPdf(letter("Product and Design"), assets));
});

test("every role is complete, unique and fits the page at nearly full size", async () => {
  const fonts = await embedFonts(await PDFDocument.create(), assets);
  let smallest = 99;
  for (const r of ROLES) {
    assert.ok(r.title && r.department && r.sub && !r.description.includes("undefined"), r.title);
    assert.equal(ROLES.filter((o) => sameRole(o.title, r.title)).length, 1, `duplicate: ${r.title}`);
    const size = layout(letter(r.title, { start_date: "2026-09-22", end_date: "2027-02-28" }), fonts)[2].size;
    smallest = Math.min(smallest, size);
    assert.ok(size >= 14, `${r.title} shrinks to ${size}`);
    for (const s of ["9999999", "performance"]) {
      const lines = layout(letter(r.title, { start_date: "2026-09-22", end_date: "2027-02-28", description: withStipend(r.description, stipendLine(s)) }), fonts);
      assert.ok(lines[2].size >= 14, `${r.title} with stipend shrinks to ${lines[2].size}`);
    }
  }
  console.log(`${ROLES.length} roles, ${new Set(ROLES.map((r) => r.department)).size} departments, smallest text ${smallest}pt`);
});

test("awkward input", async () => {
  const fonts = await embedFonts(await PDFDocument.create(), assets);
  assert.throws(() => layout(letter("HR Operations", { student_name: "प्रिया" }), fonts), /cannot be printed/);
  assert.throws(() => layout(letter("HR Operations", { description: "word ".repeat(900) }), fonts), /too long/);
  layout(letter("HR Operations", { student_name: "Zoë ".repeat(25) }), fonts);
  assert.equal(fileName(letter("HR Operations", { student_name: " Zoë / O'Neil. " })), "Zoë_O_Neil_Internship_Letter.pdf");
  assert.equal(problems(letter("HR Operations")).length, 0);
  assert.equal(problems(letter("HR Operations", { email: "x", end_date: "2026-10-15" })).length, 2);
});

test("stipend", () => {
  for (const s of ["5000", "5,000", "₹5000", "Rs. 5,000/-", "5000.00", "INR 5000 per month", "5000/month"])
    assert.equal(stipendLine(s), "You will receive a stipend of ₹5,000 per month during your internship.", s);
  assert.match(stipendLine("1,50,000")!, /₹1,50,000 per/);
  assert.match(stipendLine("Performance Based")!, /performance-based stipend/);
  for (const s of ["", " ", "None", "Not mentioned", "-"]) assert.equal(stipendLine(s), "", s);
  for (const s of ["0", "5000.50", "-500", "5k", "5000-8000", "5,0", "unpaid"]) assert.equal(stipendLine(s), undefined, s);
  const sales = letter("Sales");
  assert.equal(withStipend(sales.description, ""), sales.description);
  assert.ok(withStipend(sales.description, stipendLine("5000")).endsWith("\nYou will receive a stipend of ₹5,000 per month during your internship."));
  assert.ok(problems({ ...sales, description: withStipend("", stipendLine("5000")) }).includes("Add a role description"));
});

test("durations", () => {
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(duration("2026-10-15", "2027-01-15"), "3 months");
  assert.equal(duration("2026-10-01", "2026-12-31"), "3 months");
  assert.equal(duration("2026-10-01", "2026-11-01"), "1 month");
  assert.equal(duration("2026-10-01", "2026-11-16"), "1 month and 15 days");
  assert.equal(duration("2026-10-01", "2026-10-14"), "2 weeks");
  assert.equal(duration("2026-10-01", "2026-10-10"), "10 days");
});

test("search", () => {
  assert.equal(searchRoles(ROLES, "software dev")[0].title, "Software Developer");
  assert.equal(searchRoles(ROLES, "ui ux")[0].title, "UI/UX Designer");
  assert.ok(!searchRoles(ROLES, "ui ux").some((r) => r.title.includes("Linux")));
  assert.equal(searchRoles(ROLES, "pcb")[0].title, "PCB Design Engineer");
  assert.equal(searchRoles(ROLES, "zzzz").length, 0);
  assert.equal(findRole(ROLES, "digital marketing intern")?.title, "Digital Marketing");
});

test("bulk sheets", () => {
  assert.equal(parseDate("5/10/2026"), "2026-10-05");
  assert.equal(parseDate("15th October 2026"), "2026-10-15");
  assert.equal(parseDate("31/02/2026"), "");
  assert.equal(parseDate(new Date("2026-10-15T00:00:00Z")), "2026-10-15");
  const csv = 'Student Name,Email ID,Role,Start Date,End Date\r\n"Rao, Asha",asha@example.com,Sales,15/10/2026,2027-01-15\r\n\r\n';
  assert.deepEqual(toRows(parseCsv(csv)), [{ name: "Rao, Asha", email: "asha@example.com", role: "Sales", stipend: "", start: "2026-10-15", end: "2027-01-15" }]);
  assert.equal(toRows([["Name", "Email", "From"], ["A", "a@b.co", "soon"]])[0].start, "soon");
  assert.ok(problems(letter("Sales", { start_date: "soon" })).includes("Choose the start date"));
  const paid = toRows([["Name", "Email", "Stipend", "End Date"], ["A", "a@b.co", 5000, "15/01/2027"]])[0];
  assert.deepEqual([paid.stipend, paid.end], ["5000", "2027-01-15"]);
  assert.throws(() => toRows([["a", "b"]]), /column names/);
});
