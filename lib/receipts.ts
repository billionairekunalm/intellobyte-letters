import { supabase } from "./client.ts";
import type { Expense } from "./expenses.ts";
import type { Scan } from "./scan.ts";

const bucket = () => supabase.storage.from("receipts");

/** Reads every row; Supabase returns at most 1000 at a time, and a short read would make the totals wrong. */
export async function loadExpenses(): Promise<Expense[]> {
  // ponytail: loads everything and filters in the browser. Move the totals into SQL beyond about 20,000 expenses.
  const all: Expense[] = [];
  for (;;) {
    const { data, error } = await supabase.from("expenses")
      .select("id, amount, spent_on, reason, category, paid_by, personal_for, receipt")
      .order("spent_on", { ascending: false }).order("created_at", { ascending: false }).order("id").range(all.length, all.length + 999);
    if (error) throw error;
    all.push(...data);
    if (data.length < 1000) return all;
  }
}

/** Shrinks a screenshot to a small JPEG before upload. */
async function shrink(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => { throw new Error("That file is not a picture. Please choose a screenshot."); });
  const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#fff"; // JPEG has no transparency
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("The screenshot could not be read."))), "image/jpeg", 0.82));
}

/** Asks our server to read the amount, date and reason from a screenshot. */
export async function scanReceipt(picture: Blob, signal: AbortSignal): Promise<Scan> {
  const [body, { data }] = await Promise.all([shrink(picture), supabase.auth.getSession()]);
  const r = await fetch("/api/scan", { method: "POST", body, signal, headers: { authorization: `Bearer ${data.session?.access_token}` } });
  const answer = await r.json();
  if (!r.ok) throw new Error(answer.error);
  return answer;
}

export async function saveExpense(e: Omit<Expense, "id">, picture?: Blob, old?: Expense) {
  let receipt = e.receipt;
  if (picture) {
    receipt = `${crypto.randomUUID()}.jpg`;
    const { error } = await bucket().upload(receipt, await shrink(picture), { contentType: "image/jpeg" });
    if (error) throw new Error(`The screenshot was not uploaded, so nothing was saved: ${error.message}`);
  }
  const row = { ...e, receipt };
  const { error } = old
    ? await supabase.from("expenses").update(row).eq("id", old.id).select("id").single()
    : await supabase.from("expenses").insert(row);
  if (error) {
    if (picture) await bucket().remove([receipt!]);
    throw new Error(`The expense was not saved: ${error.message}`);
  }
  if (old?.receipt && old.receipt !== receipt) await bucket().remove([old.receipt]);
}

export async function deleteExpense(e: Expense) {
  const { error } = await supabase.from("expenses").delete().eq("id", e.id);
  if (error) throw error;
  if (e.receipt) await bucket().remove([e.receipt]);
}

export async function receiptUrl(name: string) {
  const { data, error } = await bucket().createSignedUrl(name, 300);
  if (error) throw error;
  return data.signedUrl;
}

/* ---------- screenshots shared from another phone app; public/sw.js puts them here ---------- */

const shared = () => ("caches" in window ? caches.open("shared-receipts") : undefined);

export async function sharedReceipts(): Promise<{ key: string; picture: Blob }[]> {
  const box = await shared();
  if (!box) return [];
  return Promise.all((await box.keys()).map(async (r) => ({ key: r.url, picture: await (await box.match(r))!.blob() })));
}

export const dropShared = async (key: string) => (await shared())?.delete(key);
