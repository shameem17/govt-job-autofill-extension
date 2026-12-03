import { copyFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const dist = resolve(root, "dist");
await mkdir(dist, { recursive: true });
await copyFile(resolve(root, "manifest.json"), resolve(dist, "manifest.json"));
console.log("Chrome extension package ready in dist/. Load this folder in chrome://extensions.");
