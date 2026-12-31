import fsd from '@feature-sliced/steiger-plugin'
import { defineConfig } from 'steiger'

export default defineConfig([
  ...fsd.configs.recommended,
  {
    ignores: [
      '**/.nuxt/**',
      '**/.output/**',
      '**/node_modules/**',
      '**/dist/**',
      '**/app/**',
      '**/tests/**',
      '**/i18n/**',
      '**/public/**'
    ]
  }
])
