// https://nuxt.com/docs/api/configuration/nuxt-config

// Base URL for GitHub Pages project sites (e.g. "/mini-games/").
// Set via the NUXT_APP_BASE_URL env var at build time (the deploy workflow
// derives it from the repository name). Defaults to "/" for local dev.
const baseURL = process.env.NUXT_APP_BASE_URL || "/";

export default defineNuxtConfig({
  compatibilityDate: "2026-06-02",
  ssr: true,
  devtools: { enabled: false },

  app: {
    baseURL,
    head: {
      htmlAttrs: { lang: "zh-Hant" },
      title: "遊樂場：網頁小遊戲",
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        {
          name: "description",
          content:
            "在瀏覽器裡玩關燈、交叉翻燈、四格旋盤等益智遊戲，或和朋友在同一支手機、同一台電腦上對弈。每款遊戲都附玩法與思路。",
        },
        { name: "theme-color", content: "#141317" },
      ],
      link: [
        { rel: "icon", type: "image/svg+xml", href: `${baseURL}favicon.svg` },
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        { rel: "preconnect", href: "https://fonts.gstatic.com", crossorigin: "" },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Huninn&family=Noto+Sans+TC:wght@400;500;700&display=swap",
        },
      ],
    },
  },

  css: [
    "~/assets/css/tokens.css",
    "~/assets/css/base.css",
    "~/assets/css/ui.css",
    "~/assets/css/home.css",
  ],

  // Keep component filenames as their tag names (no directory prefix),
  // so components/games/SnakeGame.vue is <SnakeGame/>, not <GamesSnakeGame/>.
  components: [{ path: "~/components", pathPrefix: false }],

  // Static hosting on GitHub Pages: adds .nojekyll + 404.html on `nuxt generate`.
  nitro: {
    preset: "github_pages",
  },
});
