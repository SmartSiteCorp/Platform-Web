import { copyFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const source = join(dirname(require.resolve("web-ifc")), "web-ifc.wasm");
const destination = fileURLToPath(new URL("../public/ifc/", import.meta.url));
await mkdir(destination, { recursive: true });
await copyFile(source, join(destination, "web-ifc.wasm"));
