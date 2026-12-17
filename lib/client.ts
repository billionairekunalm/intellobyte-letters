import { createClient } from "@supabase/supabase-js";
import { PDFDocument } from "pdf-lib";
import { embedFonts, type Assets, type Fonts, type Letter } from "./letter.ts";
import { ROLES, sameRole, type Role } from "./roles.ts";

// These two values are public by design: every visitor's browser receives them, and the
// database rules in supabase/schema.sql protect the data. Keeping them here means a host
// such as Vercel builds with no setup. Environment variables still take precedence.
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://ntqthckohctfxyqwtkbu.supabase.co",
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_QBGuhlLEARRY2T0hryP2Tw_jWUMAIv3",
);

export type SavedLetter = Letter & { id: string; created_at: string };

const load = async (path: string) => {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`Could not load ${path}`);
  return r.arrayBuffer();
};

let pending: Promise<{ assets: Assets; fonts: Fonts }> | undefined;
/** Letterhead and fonts, loaded once per visit. */
export function getKit() {
  return (pending ??= (async () => {
    const [letterhead, regular, bold] = await Promise.all(
      ["/letter/letterhead.pdf", "/fonts/Tinos-Regular.ttf", "/fonts/Tinos-Bold.ttf"].map(load),
    );
    const assets = { letterhead, regular, bold };
    return { assets, fonts: await embedFonts(await PDFDocument.create(), assets) };
  })().catch((e) => {
    pending = undefined; // allow a retry after a network failure
    throw e;
  }));
}

/** Built-in roles, with the user's own roles added or replacing them. */
export async function loadRoles(): Promise<Role[]> {
  const { data, error } = await supabase.from("custom_roles").select("department, sub, title, description").order("title");
  if (error) throw error;
  const custom = data as Role[];
  return [...ROLES.filter((r) => !custom.some((c) => sameRole(c.title, r.title))), ...custom];
}

export async function saveLetters(letters: Letter[]) {
  const { error } = await supabase.from("letters").insert(letters);
  if (error) throw new Error(`Nothing was generated because saving failed: ${error.message}`);
}

export function download(data: BlobPart, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const message = (e: unknown) =>
  e && typeof e === "object" && "message" in e ? String(e.message) : "Something went wrong. Please try again.";
