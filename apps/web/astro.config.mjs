import node from "@astrojs/node";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";
import { loadEnv } from "vite";

const { PUBLIC_MEDUSA_BACKEND_URL } = loadEnv(
  process.env.NODE_ENV ?? "",
  process.cwd(),
  "",
);

// The only remote images /_image may load: uploads of our own Medusa, by its
// public address and by MEDUSA_INTERNAL_URL (server-side fetches in Docker).
const medusaUploads = [PUBLIC_MEDUSA_BACKEND_URL, "http://medusa:9000"]
  .filter((url) => !!url)
  .map((url) => {
    const { protocol, hostname, port } = new URL(url);
    return {
      protocol: protocol.slice(0, -1),
      hostname,
      port,
      pathname: "/static/**",
    };
  });

// https://astro.build/config
export default defineConfig({
  site: "https://shroom-mates.de",
  // Marketing pages are prerendered; shop pages opt out with
  // `export const prerender = false`.
  output: "static",
  trailingSlash: "always",
  // Load the next page on hover/touch so cross-document view transitions
  // start without waiting for the server.
  prefetch: { prefetchAll: true, defaultStrategy: "hover" },
  redirects: {
    "/about": "/ueber-uns/",
    "/shrooms": "/unsere-pilze/",
    "/news": "/",
    "/rezepte": "/",
  },
  adapter: node({
    mode: "standalone",
    // The app only receives CMS preview data (limit in pages/vorschau/render.ts);
    // the adapter's default is 1 GB.
    bodySizeLimit: 512 * 1024,
  }),
  integrations: [
    react(),
    sitemap({
      // The shop sitemap (products from Medusa) is an SSR endpoint.
      customSitemaps: ["https://shroom-mates.de/sitemap.xml"],
      filter: (page) => {
        const path = new URL(page).pathname;
        return !(
          path.startsWith("/shop/") ||
          [
            "/about/",
            "/shrooms/",
            "/news/",
            "/rezepte/",
            "/vertrag-widerrufen/",
          ].includes(path)
        );
      },
    }),
  ],
  server: {
    port: 8000,
    host: true,
  },
  vite: {
    // CSP is `script-src 'self'`: never inline hoisted scripts into the HTML.
    build: {
      assetsInlineLimit: 0,
    },
    resolve: {
      dedupe: ["react", "react-dom"],
    },
    ssr: {
      // Bundle @medusajs/js-sdk during SSR — its ESM build has bare
      // directory imports (./admin) that Node's ESM loader rejects.
      // Vite's own resolver handles these correctly when bundling.
      noExternal: ["@medusajs/js-sdk"],
    },
  },
  image: {
    service: {
      entrypoint: "./src/lib/image-service.ts",
      config: { quality: 85 },
    },
    breakpoints: [320, 640, 768, 1024, 1280, 1600],
    remotePatterns: medusaUploads,
  },
});
