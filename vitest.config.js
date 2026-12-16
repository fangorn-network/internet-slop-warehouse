import { configDefaults, defineConfig } from "vitest/config";

// Mirrored repos keep their own tests; they're someone else's files, not this repo's suite.
export default defineConfig({ test: { exclude: [...configDefaults.exclude, "parts/upstream/**"] } });
