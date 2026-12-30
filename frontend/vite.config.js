import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Le résultat est écrit dans static/gestion : Django le sert directement.
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "../static/gestion",
    assetsInlineLimit: 100000, // le logo est inclus dans app.js
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: { input: "src/main.jsx", output: { entryFileNames: "app.js", inlineDynamicImports: true } },
  },
});
