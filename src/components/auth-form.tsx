"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { post } from "@/lib/client";
import { Banner, Button, Card, Field, Input } from "./ui";

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("demo@example.com");
  const [password, setPassword] = useState("demo1234");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      await post(`/api/auth/${mode}`, { email, password });
      router.push("/report");
      router.refresh();
    } catch (caught) {
      setError((caught as Error).message);
      setBusy(false);
    }
  }

  return (
    <Card className="mt-6 p-6">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email">
          <Input
            type="email"
            value={email}
            autoComplete="email"
            required
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>

        <Field label="Password" hint={mode === "signup" ? "At least 8 characters." : undefined}>
          <Input
            type="password"
            value={password}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>

        {error ? <Banner tone="error">{error}</Banner> : null}

        <Button type="submit" variant="primary" disabled={busy} className="w-full">
          {busy ? "Working…" : mode === "login" ? "Sign in" : "Create account"}
        </Button>
      </form>

      <p className="mt-4 text-center text-sm text-muted">
        {mode === "login" ? "No account yet?" : "Already have an account?"}{" "}
        <button
          type="button"
          className="font-medium text-brand hover:underline"
          onClick={() => {
            setMode(mode === "login" ? "signup" : "login");
            setError(null);
          }}
        >
          {mode === "login" ? "Create one" : "Sign in"}
        </button>
      </p>

      <p className="mt-4 rounded-md bg-canvas px-3 py-2 text-center text-xs text-muted">
        Demo account is pre-filled — sign in to see seeded data.
      </p>
    </Card>
  );
}
