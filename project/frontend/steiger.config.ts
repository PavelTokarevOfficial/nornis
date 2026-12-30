import fsd from '@feature-sliced/steiger-plugin'
import { defineConfig } from 'steiger'

export default defineConfig([
  ...fsd.configs.recommended,
  {
    ignores: ['**/.nuxt/**', '**/node_modules/**', '**/dist/**']
  },
  {
    // Nuxt routing files live in app/pages and follow file-based routing rules.
    files: ['./app/pages/**'],
    rules: {
      'fsd/no-layer-public-api': 'off',
      'fsd/no-segmentless-slices': 'off',
      'fsd/no-segments-on-sliced-layers': 'off'
    }
  },
  {
    // These switchers are shared by the landing page and the app page.
    files: ['./app/features/locale-switcher/**', './app/features/theme-switcher/**'],
    rules: {
      'fsd/insignificant-slice': 'off'
    }
  }
])
