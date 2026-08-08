import { defineConfig } from "drizzle-kit";

import { loadEnv } from "./src/lib/load-env";

loadEnv();

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    // `generate` only reads the schema, so it must work before a database
    // exists. `migrate` and `push` will fail loudly on the placeholder.
    url: process.env.DATABASE_URL ?? "postgresql://placeholder/placeholder",
  },
  strict: true,
  verbose: true,
});
