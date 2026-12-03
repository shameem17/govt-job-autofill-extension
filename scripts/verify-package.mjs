import { existsSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";

const dist = resolve(process.cwd(), "dist");
const required = ["manifest.json", "popup.html", "content.js"];
for (const file of required) {
  if (!existsSync(resolve(dist, file))) throw new Error("Missing packaged file: " + file);
}
const manifest = JSON.parse(readFileSync(resolve(dist, "manifest.json"), "utf8"));
if (manifest.action?.default_popup !== "popup.html") throw new Error("Manifest popup path is incorrect.");

const html = readFileSync(resolve(dist, "popup.html"), "utf8");
const scripts = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map(match => match[1]);
if (scripts.length === 0) throw new Error("No compiled popup script reference found.");
if (scripts.some(src => /\.tsx?($|\?)/i.test(src))) throw new Error("Popup still references a TypeScript source file.");
for (const src of scripts) {
  const localPath = resolve(dist, src.replace(/^\.\//, ""));
  if (!localPath.startsWith(dist + "/") || !existsSync(localPath)) {
    throw new Error("Popup script does not resolve inside dist/: " + src);
  }
}
console.log("Package verification passed: manifest, popup, content script, and compiled popup assets are present.");
