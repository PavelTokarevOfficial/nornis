import { mountSuspended } from '@nuxt/test-utils/runtime'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { ThemeSwitcher } from '~~/features/theme-switcher'

describe('ThemeSwitcher', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ''
  })

  it('renders an accessible button with a localized label', async () => {
    const wrapper = await mountSuspended(ThemeSwitcher)
    const button = wrapper.get('button')

    expect(button.attributes('aria-label')).toBeTruthy()
    expect(button.attributes('title')).toBe(button.attributes('aria-label'))
    expect(button.classes()).toContain('cursor-pointer')
  })

  it('toggles the theme, updates the document class and persists the choice', async () => {
    const wrapper = await mountSuspended(ThemeSwitcher)
    const button = wrapper.get('button')

    await button.trigger('click')
    await nextTick()

    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem('nornis-theme')).toBe('dark')

    await button.trigger('click')
    await nextTick()

    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(localStorage.getItem('nornis-theme')).toBe('light')
  })
})
