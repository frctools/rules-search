// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: "2024-11-01",
  devtools: { enabled: true },
  modules: ["@nuxt/ui", /*"@nuxt/fonts",*/ "@nuxtjs/plausible"],
  css: ["~/assets/css/main.css"],
  runtimeConfig: {
    meiliHost: "https://meilisearch.frctools.com",
    meiliReadKey:
      "2db41b6a1ce3e0daf62e36d67f996e60f41a07807588971a050d7bfb74df5efe",
    fireworksKey: process.env.FIREWORKS_KEY,
    fireworksModel:
      process.env.FIREWORKS_MODEL ||
      "accounts/fireworks/routers/deepseek-v4p1-flash-1214-ultrafast",
  },

  fonts: {
    families: [{ name: "Bricolage Grotesque", provider: "google" }],
    defaults: {
      weights: [400, 500, 600],
      styles: ["normal", "italic"],
      subsets: ["greek-ext", "greek", "latin-ext", "latin"],
    },
  },

  nitro: {
    externals: {
      inline: ["canvas"],
    },
    rollupConfig: {
      external: ["canvas"],
    },
    cloudflare: {
      deployConfig: true,
      nodeCompat: true,
      wrangler: {
        observability: {
          logs: {
            enabled: true,
            invocation_logs: true,
          },
        },
      },
    },
    unenv: {
      alias: {
        "punycode/": "node:punycode",
      },
    },

    experimental: {
      //openAPI: true,
    },
    preset: "cloudflare_module",
  },

  app: {
    head: {
      link: [{ rel: "icon", type: "image/x-icon", href: "/logo.svg" }],
    },
  },
  plausible: {
    apiHost: "https://possible.grahamsh.com",
  },
  vite: {
    server: { allowedHosts: [".trycloudflare.com"] },
    build: {
      rollupOptions: {
        external: ["canvas"],
      },
    },
    resolve: {
      external: ["canvas"],
    },
  },
});
