// Check direct production imports. Go and tsc still own module resolution.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const problems = [];
for (const file of readdirSync(root)) {
  if (/\.(go|tsx?|jsx?|mjs|css|sql|py)$/.test(file))
    problems.push("Source file in root: " + file);
}

// Group subpackages with their owner. The composition root imports all features.
const allowed = {
  cmd: ["app", "platform"],
  app: [
    "collection",
    "events",
    "market",
    "portfolio",
    "research",
    "platform",
    "web",
  ],
  collection: ["events", "market", "platform"],
  events: ["market", "platform"],
  portfolio: ["market", "platform"],
  research: ["market", "platform"],
  market: ["platform"],
  platform: [],
  web: [],
};
const owner = (path) =>
  path.replace(/^cuevest\/(internal\/)?/, "").split("/")[0];
const imports = execFileSync(
  "go",
  ["list", "-f", '{{.ImportPath}} {{join .Imports " "}}', "./..."],
  { cwd: root, encoding: "utf8" },
);
for (const line of imports.trim().split("\n")) {
  const [pkg, ...deps] = line.split(" ");
  const group = owner(pkg);
  if (!Object.hasOwn(allowed, group))
    problems.push("Undeclared Go package: " + pkg);
  for (const dep of deps.filter((d) => d.startsWith("cuevest/"))) {
    if (group !== owner(dep) && !allowed[group]?.includes(owner(dep)))
      problems.push(pkg + " -> " + dep);
  }
}

const src = join(root, "web/src");
const layer = (path) => {
  const [area, feature] = path.split(sep);
  return area === "features" && feature ? "features/" + feature : area;
};
for (const file of readdirSync(src, { recursive: true })) {
  if (!/\.(tsx?|mjs)$/.test(file)) continue;
  const from = layer(file);
  if (
    !["app", "theme", "shared"].includes(from) &&
    !from.startsWith("features/")
  )
    problems.push("Unassigned UI module: " + file);
  const { importedFiles } = ts.preProcessFile(
    readFileSync(join(src, file), "utf8"),
    true,
    true,
  );
  for (const { fileName: spec } of importedFiles) {
    if (!spec.startsWith(".")) continue;
    const target = relative(src, resolve(src, dirname(file), spec));
    const to = layer(target);
    if (to !== ".." && (from === to || from === "app" || to === "shared"))
      continue;
    problems.push(file + " -> " + target);
  }
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
} else console.log("Architecture checks passed");
