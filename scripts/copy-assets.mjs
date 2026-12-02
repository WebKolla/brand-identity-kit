// tsc emits JSON imports, but make the CLI entry executable after build.
import { chmod } from "node:fs/promises";
await chmod(new URL("../dist/cli/index.js", import.meta.url), 0o755);
