"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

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
      <form className="login" onSubmit={submit}>
        <h1>{title}</h1>
        <input
          className="input"
          type="password"
          placeholder="Gallery password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-label="Gallery password"
        />
        <button className="btn btn-solid" type="submit" disabled={busy || !password}>
          {busy ? "Entering…" : "Enter"}
        </button>
        <p className="error-text" role="alert">
          {error}
        </p>
      </form>
    </main>
  );
}
