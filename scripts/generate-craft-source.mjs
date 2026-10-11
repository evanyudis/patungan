import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

const files = [
  "components/craft/tear-receipt.tsx",
  "components/craft/rolling-number.tsx",
  "components/craft/assigning-chips.tsx",
  "components/craft/paid-button.tsx",
  "components/craft/add-person-flow.tsx",
];

const entries = await Promise.all(
  files.map(async (file) => {
    const slug = basename(file, ".tsx");
    const source = await readFile(file, "utf8");
    return [slug, source];
  }),
);

await mkdir("lib/generated", { recursive: true });
await writeFile(
  join("lib", "generated", "craft-source.ts"),
  `export const craftSource = ${JSON.stringify(Object.fromEntries(entries), null, 2)} as const;\n`,
);
