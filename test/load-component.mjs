import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

export async function loadComponent(file, directory, loaded = new Map()) {
  if (loaded.has(file)) return loaded.get(file);
  const target = join(directory, file.replaceAll("/", "-").replace(/\.tsx?$/, ".mjs"));
  const url = pathToFileURL(target).href;
  loaded.set(file, url);
  let source = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
  const aliases = [...source.matchAll(/from "(@\/[^"]+|#transfer|#split)"/g)];
  for (const [, alias] of aliases) {
    const stem = alias === "#transfer" ? "lib/transfer" : alias === "#split" ? "lib/split" : alias.slice(2);
    const dependency = stem.startsWith("lib/") ? `${stem}.ts` : `${stem}.tsx`;
    const child = await loadComponent(dependency, directory, loaded);
    source = source.replaceAll(`"${alias}"`, JSON.stringify(child));
  }
  await mkdir(directory, { recursive: true });
  await writeFile(target, ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext } }).outputText);
  return url;
}
