import { defineConfig } from "vite";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

// pages of the site: the front page plus one page per folder in visualisers/
const page = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const visualisers = readdirSync(page("./visualisers"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);
const pages = Object.fromEntries([
  ["home", page("./index.html")],
  ...visualisers.map((name) => [name, page(`./visualisers/${name}/index.html`)]),
]);

// https://vite.dev/config/
export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    assetsDir: "assets",
    rollupOptions: { input: pages },
  },
  server: {
    port: 8080,
    open: true,
  },
});