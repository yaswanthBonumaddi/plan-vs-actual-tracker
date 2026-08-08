import { loadEnv } from "./src/lib/load-env";

// Runs before test modules are imported, which matters because ESM hoists the
// imports in the integration suite above any top-level call it could make.
loadEnv();
