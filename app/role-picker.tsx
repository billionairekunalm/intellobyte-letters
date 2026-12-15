"use client";
import { useMemo, useState } from "react";
import { describe, searchRoles, type Role } from "../lib/roles.ts";

const unique = (a: string[]) => [...new Set(a.filter(Boolean))];

export default function RolePicker({ roles, value, pick }: { roles: Role[]; value: Role; pick: (r: Role) => void }) {
  const [query, setQuery] = useState("");
  const found = useMemo(() => searchRoles(roles, query), [roles, query]);
  const choose = (r: Role) => { pick(r); setQuery(""); };
  const pool = roles.filter((r) => (!value.department || r.department === value.department) && (!value.sub || r.sub === value.sub));

  function addNew() {
    const title = query.trim().replace(/\s+/g, " ");
    choose({
      title,
      department: value.department || "Other",
      sub: value.sub || "Custom roles",
      description: describe(
        `${title} responsibilities, industry tools, professional communication, documentation, teamwork, and problem-solving`,
        "completing assigned tasks, researching relevant topics, preparing documents, maintaining records, and supporting day-to-day team activities",
        "team members and mentors to understand requirements, share progress, and contribute to high-quality results",
      ),
    });
  }

  return (
    <fieldset>
      <legend>Role</legend>
      <div className="search" onKeyDown={(e) => { if (e.key === "Escape") setQuery(""); }}>
        <label>Search all {roles.length} roles
          <input type="search" value={query} placeholder="Try developer, PCB, HR, SEO…" autoComplete="off" maxLength={80}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (found[0]) choose(found[0]); } }} />
        </label>
        {query.trim() && (
          <ul className="results">
            {found.map((r) => (
              <li key={r.title}><button type="button" onClick={() => choose(r)}>{r.title}<small>{r.department} · {r.sub}</small></button></li>
            ))}
            <li><button type="button" onClick={addNew}>Add “{query.trim()}” as a new role<small>You can edit its description afterwards</small></button></li>
          </ul>
        )}
      </div>
      <div className="two">
        <label>Department
          <select value={value.department} onChange={(e) => pick({ department: e.target.value, sub: "", title: "", description: "" })}>
            <option value="">All departments</option>
            {unique([...roles.map((r) => r.department), value.department]).map((d) => <option key={d}>{d}</option>)}
          </select>
        </label>
        <label>Sub-department
          <select value={value.sub} disabled={!value.department} onChange={(e) => pick({ department: value.department, sub: e.target.value, title: "", description: "" })}>
            <option value="">All sub-departments</option>
            {unique([...roles.filter((r) => r.department === value.department).map((r) => r.sub), value.sub]).map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
      </div>
      <label>Internship role
        <select value={value.title} onChange={(e) => {
          const r = roles.find((r) => r.title === e.target.value);
          if (r) pick(r);
        }}>
          <option value="">Choose a role</option>
          {unique([...pool.map((r) => r.title), value.title]).map((t) => <option key={t}>{t}</option>)}
        </select>
      </label>
    </fieldset>
  );
}
