import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { fumadocsMdx } from "fumadocs-mdx/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [fumadocsMdx(), tailwindcss(), reactRouter()],
  worker: { format: "es" },
  resolve: { tsconfigPaths: true },
  // The CSP allows fonts from this origin only, not data: URLs.
  build: { assetsInlineLimit: 0 },
});
