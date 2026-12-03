import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const dist = resolve(root, "dist");
await mkdir(dist, { recursive: true });

const sourceHtml = await readFile(resolve(root, "popup.html"), "utf8");
const sourceScript = '<script type="module" src="/src/popup/popup.ts"></script>';
if (!sourceHtml.includes(sourceScript)) {
  throw new Error("Source popup.html no longer contains the expected TypeScript entry point.");
}
const packagedHtml = sourceHtml.replace(sourceScript, '<script type="module" src="./popup.js"></script>');
await writeFile(resolve(dist, "popup.html"), packagedHtml, "utf8");
await copyFile(resolve(root, "manifest.json"), resolve(dist, "manifest.json"));
console.log("Chrome extension package generated in dist/ with compiled popup.js and content.js.");
