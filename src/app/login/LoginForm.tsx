"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      router.replace("/studio");
      router.refresh();
      return;
    }
    const data = await res.json().catch(() => ({}));
    setError(data.error || "Something went wrong");
    setBusy(false);
  }

  return (
    <form className="login" onSubmit={submit}>
      <h1>Studio</h1>
      <input
        className="input"
        type="password"
        placeholder="Password"
        autoFocus
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        aria-label="Password"
      />
      <button className="btn btn-solid" type="submit" disabled={busy || !password}>
        {busy ? "Entering…" : "Enter"}
      </button>
      <p className="error-text" role="alert">
        {error}
      </p>
    </form>
  );
}
