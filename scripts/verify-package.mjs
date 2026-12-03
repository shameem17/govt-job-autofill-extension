import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const dist = resolve(process.cwd(), "dist");
for (const file of ["manifest.json", "popup.html", "popup.js", "content.js"]) {
  if (!existsSync(resolve(dist, file))) throw new Error("Missing packaged file: " + file);
}
const manifest = JSON.parse(readFileSync(resolve(dist, "manifest.json"), "utf8"));
if (manifest.action?.default_popup !== "popup.html") throw new Error("Manifest popup path is incorrect.");
const html = readFileSync(resolve(dist, "popup.html"), "utf8");
if (!html.includes('<script type="module" src="./popup.js"></script>')) {
  throw new Error("Packaged popup does not load the compiled ./popup.js bundle.");
}
if (html.includes("/src/popup/popup.ts") || html.includes(".tsx")) {
  throw new Error("Packaged popup still references TypeScript source.");
}
const popupJs = readFileSync(resolve(dist, "popup.js"), "utf8");
if (!popupJs.includes("createVault") || !popupJs.includes("unlockVault")) {
  throw new Error("Compiled popup bundle is missing expected UI event handlers.");
}
console.log("Package verification passed: popup HTML loads compiled popup.js and all extension assets exist.");
