import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export default defineConfig({
  base: process.env.DESIGNBOX_BASE_PATH || "/",
  plugins: [
    react(),
    {
      name: "designbox-offline",
      apply: "build",
      async writeBundle({ dir }) {
        if (!dir) return;
        const rootFiles = (await readdir(dir, { withFileTypes: true }))
          .filter((entry) => entry.isFile() && entry.name !== "designbox-sw.js");
        const files = [
          ...rootFiles.map((entry) => entry.name),
          ...(await readdir(join(dir, "assets"))).map((name) => `assets/${name}`),
        ].sort();
        const content = await Promise.all(files.map((file) => readFile(join(dir, file))));
        const hash = createHash("sha256");
        const script = await readFile("src/service-worker.js", "utf8");
        hash.update(script);
        files.forEach((file, index) => {
          hash.update(file);
          hash.update(content[index]);
        });
        await writeFile(join(dir, "designbox-sw.js"), script
          .replace('"__CACHE_VERSION__"', JSON.stringify(hash.digest("hex").slice(0, 16)))
          .replace('"__PRECACHE_FILES__"', JSON.stringify(files)));
      },
    },
  ],
  resolve: {
    alias: {
      "@": "/src",
    },
  },
});
