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
    // These switches are shared by the landing and app pages.
    files: [
      './app/features/locale-switcher/**',
      './app/features/theme-switcher/**',
      './app/features/auth/**'
    ],
    rules: {
      'fsd/insignificant-slice': 'off'
    }
  },
  {
    // Shared session storage lives in shared/auth; the feature owns login/logout actions.
    files: ['./app/features/auth/**'],
    rules: {
      'fsd/ambiguous-slice-names': 'off'
    }
  }
])
