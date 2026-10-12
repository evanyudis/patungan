import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

const files = [
  "components/craft/receipt-printer.tsx",
  "components/craft/rolling-number.tsx",
  "components/craft/assigning-chips.tsx",
  "components/craft/lunas-stamp.tsx",
  "components/craft/add-person-flow.tsx",
];

const css = await readFile("app/globals.css", "utf8");
const entries = await Promise.all(files.map(async (file) => {
  const source = await readFile(file, "utf8");
  return [basename(file, ".tsx"), `${source}\n/* Companion CSS (Tailwind v4; Inter font supplied by the host):\n${css.replaceAll("*/", "* /")}\n*/\n`];
}));

await mkdir("lib/generated", { recursive: true });
await writeFile(join("lib", "generated", "craft-source.ts"), `export const craftSource = ${JSON.stringify(Object.fromEntries(entries), null, 2)} as const;\n`);
