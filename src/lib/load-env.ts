import { config } from "dotenv";

// drizzle-kit and the seed script run outside Next, so .env.local isn't loaded
// for them automatically.
export function loadEnv() {
  config({ path: ".env.local", quiet: true });
  config({ path: ".env", quiet: true });
}
