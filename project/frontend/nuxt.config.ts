import tailwindcss from '@tailwindcss/vite'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@nuxtjs/i18n', '@pinia/nuxt', '@vueuse/nuxt/module', '@nuxt/eslint'],
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()]
  },
  runtimeConfig: {
    public: {
      apiBase: 'http://localhost:3001/api'
    }
  },
  app: {
    head: {
      titleTemplate: '%s · Nornis',
      script: [
        {
          innerHTML: `(() => { try { let stored = localStorage.getItem('nornis-theme'); if (stored && stored.charAt(0) === '"') stored = JSON.parse(stored); const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches; const dark = stored === 'dark' || ((!stored || stored === 'auto') && systemDark); document.documentElement.classList.toggle('dark', dark); } catch {} })()`
        }
      ],
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        {
          name: 'description',
          content: 'Nornis — workspace for fictional universes and AI-assisted screenwriting.'
        }
      ]
    }
  },
  i18n: {
    locales: [
      { code: 'ru', language: 'ru-RU', name: 'Русский', file: 'ru.json' },
      { code: 'en', language: 'en-US', name: 'English', file: 'en.json' }
    ],
    defaultLocale: 'ru',
    strategy: 'prefix_except_default',
    langDir: 'locales',
    detectBrowserLanguage: false
  },
  routeRules: {
    '/app/**': { ssr: false },
    '/en/app/**': { ssr: false }
  },
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true }
})
