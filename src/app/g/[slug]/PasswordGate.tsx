"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LockIcon } from "@/components/Icons";

export default function PasswordGate({ slug, title }: { slug: string; title: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password) return;
    setBusy(true);
    setError("");
    const res = await fetch(`/api/g/${slug}/unlock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      router.refresh();
      return;
    }
    const data = await res.json().catch(() => ({}));
    setError(data.error || "Incorrect password");
    setBusy(false);
  }

  return (
    <main className="login-wrap">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-halo" aria-hidden="true">
          <div className="auth-halo-inner">
            <LockIcon size={20} />
          </div>
        </div>
        <h1 className="auth-title">{title}</h1>
        <p className="auth-sub">Enter the gallery password to view photos.</p>
        <div className="auth-divider" />

        <div className="auth-field">
          <label className="auth-label" htmlFor="gallery-pw">
            Gallery Password
          </label>
          <div className="auth-input-wrap">
            <span className="auth-input-icon" aria-hidden="true">
              <LockIcon size={15} />
            </span>
            <input
              id="gallery-pw"
              className="auth-input"
              type="password"
              placeholder="Enter password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        </div>

        <button className="btn-primary auth-submit" type="submit" disabled={busy || !password}>
          {busy ? "Entering…" : "Open Gallery"}
        </button>

        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
      </form>
    </main>
  );
}
