"use client";
import { useEffect, useState } from "react";
import { message, supabase } from "../lib/client.ts";

export const Brand = () => <span className="brand">Intello<b>Byte</b></span>;

// Supabase signs people in by email, so the ID "intellobyte" is stored there as intellobyte@intellobyte.invalid.
// ".invalid" can never be a real address. A full email also works, so the owner is never locked out.
const toEmail = (id: string) => (id.includes("@") ? id : `${id.toLowerCase()}@intellobyte.invalid`);

export default function SignIn({ recovering, done }: { recovering: boolean; done: () => void }) {
  const [firstTime, setFirstTime] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean }>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.rpc("needs_owner").then(({ data }) => setFirstTime(data === true));
  }, []);

  async function submit(form: HTMLFormElement, forgot: boolean) {
    const data = new FormData(form);
    const id = String(data.get("id") ?? "").trim(), email = toEmail(id), password = String(data.get("password") ?? "");
    const here = window.location.origin;
    setBusy(true);
    setNote(undefined);
    try {
      if (recovering) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        done();
      } else if (forgot) {
        if (!id.includes("@")) throw new Error("An ID has no email to send a link to. The owner can set a new password in Supabase, under Authentication > Users.");
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: here });
        if (error) throw error;
        setNote({ text: "Check your email for a link to set a new password." });
      } else if (firstTime) {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: here } });
        if (error) throw error;
        if (!data.session) {
          setFirstTime(false);
          setNote({ text: "Almost done. Open the confirmation link we emailed you, then sign in here." });
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (e) {
      setNote({ text: message(e), bad: true });
    }
    setBusy(false);
  }

  const title = recovering ? "Set a new password" : firstTime ? "Create the owner account" : "Sign in";
  return (
    <main className="center">
      <form className="card signin" onSubmit={(e) => { e.preventDefault(); submit(e.currentTarget, false); }}>
        <Brand />
        <h1>{title}</h1>
        {firstTime && !recovering && <p className="hint">This is the first visit. The account you create now will own this platform.</p>}
        {!recovering && (firstTime
          ? <label>Email<input name="id" type="email" autoComplete="email" required /></label>
          : <label>ID<input name="id" autoComplete="username" autoCapitalize="none" spellCheck={false} required /></label>)}
        <label>Password
          <input name="password" type="password" minLength={8} required autoComplete={recovering || firstTime ? "new-password" : "current-password"} />
        </label>
        {note && <p className={note.bad ? "notice bad" : "notice"} role="status">{note.text}</p>}
        <button className="primary" disabled={busy}>{busy ? "Please wait…" : title}</button>
        {!recovering && (firstTime
          ? <button type="button" className="link" onClick={() => setFirstTime(false)}>I already have an account</button>
          : <button type="button" className="link" disabled={busy} onClick={(e) => submit(e.currentTarget.form!, true)}>Forgot password?</button>)}
      </form>
    </main>
  );
}
