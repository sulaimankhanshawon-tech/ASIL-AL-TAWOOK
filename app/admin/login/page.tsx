"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import "../admin.css";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) { setError("Supabase environment variables are missing."); return; }
    setBusy(true); setError("");
    const { error: loginError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (loginError) { setError(loginError.message); setBusy(false); return; }
    const { data, error: roleError } = await supabase.rpc("is_restaurant_admin");
    if (roleError || data !== true) {
      await supabase.auth.signOut();
      setError("This account is not authorised as a restaurant administrator.");
      setBusy(false);
      return;
    }
    router.replace("/admin");
  }

  return <main className="admin-shell">
    <section className="admin-login-card">
      <a className="admin-logo" href="/">A<span>.</span></a>
      <p className="admin-kicker">ASIL AL TAWOOK · أصيل الطاووق</p>
      <h1>Admin sign in</h1>
      <p className="admin-muted">Sign in with your authorised restaurant account.</p>
      <form onSubmit={submit} className="admin-form">
        <label>Email address<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} /></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} /></label>
        {error && <p className="admin-error">{error}</p>}
        <button className="admin-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in securely"}</button>
      </form>
      <a className="admin-back" href="/">← Back to restaurant</a>
    </section>
  </main>;
}
