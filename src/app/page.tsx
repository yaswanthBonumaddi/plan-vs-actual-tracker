import { redirect } from "next/navigation";

import { getCurrentUser } from "@/server/users";

export default async function Home() {
  redirect((await getCurrentUser()) ? "/report" : "/login");
}
