"use client";

import { useRouter } from "next/navigation";

import { post } from "@/lib/client";
import { Button } from "./ui";

export function SignOutButton() {
  const router = useRouter();

  return (
    <Button
      variant="ghost"
      onClick={async () => {
        await post("/api/auth/logout", {});
        router.push("/login");
        router.refresh();
      }}
    >
      Sign out
    </Button>
  );
}
