import { loadEnv } from "./load-env";

// Importing this module loads .env.local. Import it above anything that reads
// process.env at module scope — imports are hoisted, but they evaluate in the
// order they're written.
loadEnv();
