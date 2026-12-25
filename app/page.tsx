"use client";
import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { loadRoles, message, supabase } from "../lib/client.ts";
import type { Role } from "../lib/roles.ts";
import Bulk from "./bulk";
import Expenses from "./expenses";
import Generator from "./generator";
import History from "./history";
import SignIn, { Brand } from "./sign-in";

const TABS = { expenses: "Expenses", letter: "Create letter", upload: "Upload many", history: "Letter history" };
type Tab = keyof typeof TABS;

export default function Page() {
  const [user, setUser] = useState<User | null>();
  const [recovering, setRecovering] = useState(false);
  const [roles, setRoles] = useState<Role[]>();
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>(() => {
    const asked = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("tab");
    return asked && asked in TABS ? (asked as Tab) : "letter";
  });

  useEffect(() => {
    navigator.serviceWorker?.register("/sw.js").catch(() => {}); // only needed for sharing from the phone
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      setUser(session?.user ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function refresh() {
    try {
      const { data, error } = await supabase.from("staff").select("user_id");
      if (error) throw error;
      setDenied(!data.length);
      if (data.length) setRoles(await loadRoles());
      setError("");
    } catch (e) {
      setError(message(e));
    }
  }
  const id = user?.id;
  useEffect(() => {
    setRoles(undefined);
    setDenied(false);
    if (id) refresh();
  }, [id]);

  if (user === undefined) return <main className="center" aria-busy="true">Loading…</main>;
  if (!user || recovering) return <SignIn recovering={recovering} done={() => setRecovering(false)} />;

  return (
    <>
      <header className="bar">
        <Brand />
        <nav aria-label="Sections">
          {(Object.keys(TABS) as Tab[]).map((t) => (
            <button key={t} aria-current={t === tab ? "page" : undefined} onClick={() => { setTab(t); history.replaceState(null, "", `?tab=${t}`); }}>{TABS[t]}</button>
          ))}
        </nav>
        <button onClick={() => supabase.auth.signOut()}>Sign out</button>
      </header>
      {error && <p className="notice bad" role="alert">{error} <button className="link" onClick={refresh}>Try again</button></p>}
      {denied && <p className="notice bad" role="alert">{user.email} does not have access. Ask the owner to add this account.</p>}
      {roles && (
        <main>
          {/* Hidden, not unmounted: switching tabs must not lose a half-filled form. */}
          <div hidden={tab !== "letter"}><Generator roles={roles} refresh={refresh} /></div>
          <div hidden={tab !== "upload"}><Bulk roles={roles} /></div>
          {tab === "history" && <History />}
          {tab === "expenses" && <Expenses />}
        </main>
      )}
    </>
  );
}
