import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"

// https://vite.dev/config/
export default defineConfig({
  // Same-origin in development too (#1591): the browser calls `/api/...` on the Vite origin and
  // this proxy forwards it to the local API, so the refresh cookie is first-party here as well and
  // a dev session behaves like a deployed one. The target is the API's own port, overridable for a
  // checkout that runs it elsewhere.
  server: {
    proxy: {
      "/api": {
        target: process.env.VITE_DEV_API_PROXY ?? "http://localhost:3000",
        changeOrigin: false,
      },
    },
  },
  plugins: [
    //  '@tanstack/router-plugin' must be passed before '@vitejs/plugin-react'
    tanstackRouter({
      target: "react",
      autoCodeSplitting: true,
    }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
})
