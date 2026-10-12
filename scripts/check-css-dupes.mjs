import { readFile } from "node:fs/promises";

export function duplicateSelectors(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const stack = [];
  const seen = new Set();
  const duplicates = new Set();
  let start = 0, quote = "", parentheses = 0;
  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    if (quote) { if (char === quote && clean[i - 1] !== "\\") quote = ""; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (char === "(") parentheses++;
    if (char === ")") parentheses--;
    if (parentheses) continue;
    if (char === "{") {
      const header = clean.slice(start, i).trim();
      const ignored = stack.some((entry) => entry.startsWith("@media"));
      if (!header.startsWith("@") && !ignored) {
        const selector = header.replace(/\s+/g, " ");
        if (seen.has(selector)) duplicates.add(selector);
        seen.add(selector);
      }
      stack.push(header); start = i + 1;
    } else if (char === "}") { stack.pop(); start = i + 1; }
    else if (char === ";") start = i + 1;
  }
  return [...duplicates];
}

if (import.meta.url === new URL(process.argv[1], "file:").href) {
  const duplicates = duplicateSelectors(await readFile("app/globals.css", "utf8"));
  if (duplicates.length) { console.error(`Repeated CSS selectors: ${duplicates.join(", ")}`); process.exitCode = 1; }
  else console.log("CSS selector check passed.");
}
