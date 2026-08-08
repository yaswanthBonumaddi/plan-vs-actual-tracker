import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth-form";
import { getCurrentUser } from "@/server/users";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/report");

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <h1 className="text-2xl font-semibold tracking-tight">Plan vs Actual</h1>
      <p className="mt-1 text-sm text-muted">
        Set monthly targets, log what you actually spent, and see the gap.
      </p>
      <AuthForm />
    </main>
  );
}
