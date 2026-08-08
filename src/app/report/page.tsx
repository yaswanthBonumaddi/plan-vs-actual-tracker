import { redirect } from "next/navigation";

import { ReportView } from "@/components/report-view";
import { SignOutButton } from "@/components/sign-out-button";
import { getUserId } from "@/lib/auth";
import { getUser } from "@/server/users";

export default async function ReportPage() {
  const userId = await getUserId();
  if (!userId) redirect("/login");

  const user = await getUser(userId);
  if (!user) redirect("/login");

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3">
          <div>
            <h1 className="text-sm font-semibold">Plan vs Actual</h1>
            <p className="text-xs text-muted">{user.email}</p>
          </div>
          <SignOutButton />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-6">
        <ReportView />
      </main>
    </div>
  );
}
