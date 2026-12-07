import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";
import { writeFileSync, mkdirSync } from "fs";
import tailwindcss from "@tailwindcss/vite";


// ─── Build Plugin: generate /version.json ───────────────────────
// Every production build writes a unique version ID (timestamp) into
// dist/version.json.  The client polls this file to detect deploys
// and prompt the user to refresh (see src/lib/app-version.ts).
// The file is NOT precached by Workbox (globPatterns doesn't include
// .json), so fetches always go straight to the network.
function generateVersionJson() {
  return {
    name: 'generate-version-json',
    apply: 'build' as const,
    closeBundle() {
      const version = `${Date.now()}`;
      const outDir = path.resolve(__dirname, 'dist');
      mkdirSync(outDir, { recursive: true });
      writeFileSync(
        path.resolve(outDir, 'version.json'),
        JSON.stringify({ version, buildTime: new Date().toISOString() }),
      );
      console.log(`[version] Generated version.json → ${version}`);
    },
  };
}


export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    tailwindcss(),
    react(),
    VitePWA({
      // Manual registration — no inline <script> injected into index.html.
      // This keeps the strict CSP (script-src 'self') intact.
      // Registration is handled by src/lib/pwa-register.ts instead.
      injectRegister: null,
      // 'prompt' → new SW waits in installed state until the app explicitly
      // calls updateSW(true).  This gives us a window to show an "Update
      // available" notification before refreshing.  (Changed from 'autoUpdate'
      // in Fase 5 — App Update Lifecycle.)
      registerType: 'autoUpdate',
      // Use the existing public/manifest.json as-is (copied to dist/ by Vite)
      manifest: false,
      includeAssets: ['favicon.ico', 'favicon.webp', 'og-image.webp'],
      workbox: {
        // Automatically clean up old precache items on SW activate
        cleanupOutdatedCaches: true,
        // Precache all built assets (JS chunks, CSS, HTML, images, fonts)
        globPatterns: ['**/*.{js,css,html,png,webp,svg,ico,woff,woff2}'],
        // Post covers in public/blog/covers/ load on demand, so installs stay small
        globIgnores: ['**/blog/covers/**'],
        // Allow up to 3 MB per individual file in the precache manifest
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // SPA: all navigation requests fall back to the cached index.html
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api/],
        // CRITICAL: Skip waiting and claim all clients immediately on activation.
        // Without this, a new SW installs but the OLD SW keeps serving stale
        // index.html (with old asset hashes) to open tabs, causing 404s on
        // dynamic imports after every deployment.
        skipWaiting: true,
        clientsClaim: true,
        runtimeCaching: [
          {
            // Legacy REST API host (/rest/v1/) — NetworkFirst with 5s timeout.
            // Serves cached responses when the device is offline or the
            // backend is slow.
            urlPattern: /^https:\/\/api\.belajarcarabelajar\.com\/rest\/v1\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'rest-api',
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 60 * 5, // 5 min
              },
              cacheableResponse: { statuses: [0, 200] },
              networkTimeoutSeconds: 5,
            },
          },
          {
            // Legacy storage host (/storage/v1/: avatars, attachments) — CacheFirst because
            // these blobs rarely change once uploaded.
            urlPattern: /^https:\/\/api\.belajarcarabelajar\.com\/storage\/v1\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'storage-files',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Google Cloud Storage — manifest icons & uploaded assets.
            urlPattern: /^https:\/\/storage\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gcs-assets',
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Google user profile pictures.
            urlPattern: /^https:\/\/lh3\.googleusercontent\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-avatars',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 14, // 14 days
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // CDN assets from belajarcarabelajar.com.
            urlPattern: /^https:\/\/cdn\.belajarcarabelajar\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'cdn-assets',
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
              },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
    generateVersionJson(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    target: "esnext",
    sourcemap: false,
    cssMinify: false,
    assetsInlineLimit: 4096,
    // Disable modulepreload polyfill — target is esnext, all modern browsers
    // support <link rel="modulepreload"> natively. This also removes the
    // inline <script> Vite would inject, which violates our strict CSP
    // (script-src without 'unsafe-inline'). See issue #50.
    modulePreload: { polyfill: false },
    rolldownOptions: {
      treeshake: true,
      output: {
        // Vite 8 minifies with Oxc and ignores the old esbuild.drop option, so
        // console and debugger stripping for production lives here now.
        minify:
          mode === "production"
            ? { compress: { dropConsole: true, dropDebugger: true }, mangle: true, codegen: true }
            : undefined,
        manualChunks: (id) => {
          // IMPORTANT: React + React DOM + Radix UI MUST be in the same chunk.
          // Radix components call React.forwardRef() at module initialization,
          // so React must already be loaded when the Radix chunk executes.
          // Splitting them causes "Cannot read properties of undefined
          // (reading 'forwardRef')" due to non-deterministic chunk load order.
          if (
            id.includes("node_modules/react/") ||
            id.includes("node_modules/react-dom/") ||
            id.includes("node_modules/scheduler/") ||
            id.includes("node_modules/@radix-ui/")
          ) {
            return "vendor-react-ui";
          }
          // React Router
          if (id.includes("node_modules/react-router")) {
            return "vendor-router";
          }
          // TanStack Query
          if (id.includes("node_modules/@tanstack/")) {
            return "vendor-query";
          }
          // Lucide icons
          if (id.includes("node_modules/lucide-react/")) {
            return "vendor-icons";
          }
        },
      },
    },
    chunkSizeWarningLimit: 500, // Warn if any chunk is > 500KB
    brotliSize: true, // Show brotli size in build summary
    // Using default terser/esbuild for JS minification in Vite
    // Vite already minifies and compresses assets in production mode
  },
}));
