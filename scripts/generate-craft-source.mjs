import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

const files = [
  "components/craft/lunas-tear-row.tsx",
  "components/craft/rolling-number.tsx",
  "components/craft/assigning-chips.tsx",
  "components/craft/paid-button.tsx",
  "components/craft/add-person-flow.tsx",
];

const entries = await Promise.all(
  files.map(async (file) => {
    const slug = basename(file, ".tsx");
    const dependencies = slug === "lunas-tear-row" ? ["components/craft/paid-button.tsx", "components/craft/rolling-number.tsx"] : [];
    const sources = await Promise.all([file, ...dependencies].map((path) => readFile(path, "utf8")));
    const imports = new Map();
    const bodies = sources.map((source) => source.replace(/^"use client";\s*/u, "").replace(/^import \{ ([^}]+) \} from "([^"]+)";\n/gmu, (_, names, module) => {
      if (module.startsWith(".")) return "";
      const symbols = imports.get(module) ?? new Set();
      names.split(", ").forEach((name) => symbols.add(name));
      imports.set(module, symbols);
      return "";
    }));
    const css = await readFile("app/globals.css", "utf8");
    const source = `"use client";\n\n${[...imports].map(([module, symbols]) => `import { ${[...symbols].join(", ")} } from "${module}";`).join("\n")}\n\n${bodies.join("\n")}\n/* Companion CSS (Tailwind v4; Inter font supplied by the host):\n${css.replaceAll("*/", "* /")}\n*/\n`;
    return [slug, source];
  }),
);

await mkdir("lib/generated", { recursive: true });
await writeFile(
  join("lib", "generated", "craft-source.ts"),
  `export const craftSource = ${JSON.stringify(Object.fromEntries(entries), null, 2)} as const;\n`,
);
