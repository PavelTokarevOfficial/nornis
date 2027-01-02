// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt(
  {
    files: ['shared/ui/**/*.vue'],
    rules: {
      'vue/multi-word-component-names': 'off',
      'vue/require-default-prop': 'off'
    }
  },
  {
    files: ['shared/ui/markdown/MarkdownContent.vue'],
    rules: {
      'vue/no-v-html': 'off'
    }
  },
  {
    files: [
      'app/**/*.vue',
      'pages/**/*.vue',
      'widgets/**/*.vue',
      'features/**/*.vue',
      'entities/**/*.vue',
      'shared/**/*.vue'
    ],
    rules: {
      'vue/html-self-closing': [
        'error',
        { html: { void: 'always', normal: 'always', component: 'always' } }
      ]
    }
  }
)
