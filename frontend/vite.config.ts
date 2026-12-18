import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
    plugins: [react(), tailwind()],
    build: {
        rollupOptions: {
            output: {
                manualChunks: {
                    charts: ["recharts"],
                    react: ["react", "react-dom", "react-router-dom"],
                },
            },
        },
    },
    preview: { proxy: { "/api": "http://127.0.0.1:3000" } },
    server: { port: 5173, strictPort: true },
});
