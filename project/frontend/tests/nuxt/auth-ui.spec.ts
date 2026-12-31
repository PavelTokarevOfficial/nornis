import { flushPromises } from '@vue/test-utils'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { LoginForm } from '~~/features/auth'
import LoginPage from '~/pages/app/login.vue'
import AppPage from '~/pages/app/index.vue'
import { AUTH_STORAGE_KEY, clearSession, getSession, setSession } from '~~/shared/session'

const { navigateToMock } = vi.hoisted(() => ({ navigateToMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateToMock)

const user = { id: 1, email: 'user@gmail.com', nickname: 'user', role: 'USER' as const, avatarUrl: null }
const session = {
  accessToken: 'access-1',
  refreshToken: 'refresh-1',
  user
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

describe('auth UI', () => {
  beforeEach(() => {
    localStorage.clear()
    clearSession()
    navigateToMock.mockReset()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(
          {
            statusCode: 401,
            errorCode: 'invalid_credentials',
            message: 'Invalid email or password'
          },
          401
        )
      )
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    clearSession()
    localStorage.clear()
  })

  it('prefills the temporary development admin credentials', async () => {
    const wrapper = await mountSuspended(LoginForm)

    expect((wrapper.get('#login-email').element as HTMLInputElement).value).toBe('admin@gmail.com')
    expect((wrapper.get('#login-password').element as HTMLInputElement).value).toBe('admin')
  })

  it('validates the login form locally and shows localized errors', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountSuspended(LoginForm)
    const form = wrapper.get('form')

    await wrapper.get('#login-email').setValue('')
    await wrapper.get('#login-password').setValue('')
    await form.trigger('submit')
    expect(wrapper.text()).toContain('Введите email и пароль.')
    expect(fetchMock).not.toHaveBeenCalled()

    await wrapper.get('#login-email').setValue('not-an-email')
    await wrapper.get('#login-password').setValue('secret')
    await form.trigger('submit')
    expect(wrapper.text()).toContain('Введите корректный email.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows a loading state while signing in and emits success', async () => {
    const response = deferred<Response>()
    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => response.promise)
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountSuspended(LoginForm)

    await wrapper.get('#login-email').setValue('user@gmail.com')
    await wrapper.get('#login-password').setValue('secret')
    await wrapper.get('form').trigger('submit')
    await nextTick()

    const button = wrapper.get('button[type="submit"]')
    expect(button.attributes('disabled')).toBeDefined()
    expect(button.text()).toContain('Вход…')

    response.resolve(
      jsonResponse({
        accessToken: 'access-1',
        refreshToken: 'refresh-1',
        expiresIn: 900,
        user
      })
    )
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://localhost:3001/api/auth/login')
    expect(wrapper.emitted('success')).toHaveLength(1)
    expect(getSession()).toEqual(session)
    expect(JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) ?? 'null')).toEqual(session)
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeUndefined()
  })

  it('shows the localized invalid credentials error from the API', async () => {
    const wrapper = await mountSuspended(LoginForm)

    await wrapper.get('#login-email').setValue('user@gmail.com')
    await wrapper.get('#login-password').setValue('wrong')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('Неверный email или пароль.')
    expect(getSession()).toBeNull()
    expect(wrapper.emitted('success')).toBeUndefined()
  })

  it('shows a localized network error and supports the English locale', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline')
      })
    )
    const wrapper = await mountSuspended(LoginForm)

    await wrapper.get('#login-email').setValue('user@gmail.com')
    await wrapper.get('#login-password').setValue('secret')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('Не удалось связаться с сервером. Попробуйте ещё раз.')

    const nuxtApp = useNuxtApp()
    await nuxtApp.$i18n.setLocale('en')
    const english = await mountSuspended(LoginForm)
    expect(english.text()).toContain('Sign in')
    expect(english.text()).toContain('Email')
    expect(english.text()).toContain('Password')
    await nuxtApp.$i18n.setLocale('ru')
  })

  it('renders the login page and redirects to the app after success', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        accessToken: 'access-1',
        refreshToken: 'refresh-1',
        expiresIn: 900,
        user
      })
    )
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = await mountSuspended(LoginPage)

    expect(wrapper.text()).toContain('Вход')
    expect(wrapper.text()).toContain('Войдите с учётной записью, выданной администратором.')
    expect(wrapper.find('header').exists()).toBe(false)
    expect(wrapper.find('a[href="/"]').exists()).toBe(true)

    await wrapper.get('#login-email').setValue(user.email)
    await wrapper.get('#login-password').setValue('secret')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(getSession()).toEqual(session)
    expect(navigateToMock).toHaveBeenCalledWith('/app', { replace: true })
  })

  it('redirects an authenticated visitor away from the login page', async () => {
    setSession(session)
    await mountSuspended(LoginPage)
    await flushPromises()

    expect(navigateToMock).toHaveBeenCalledWith('/app', { replace: true })
  })

  it('redirects unauthenticated visitors from the app page to login', async () => {
    const wrapper = await mountSuspended(AppPage)
    await flushPromises()

    expect(navigateToMock).toHaveBeenCalledWith('/app/login', { replace: true })
    expect(wrapper.text()).toBe('')
    wrapper.unmount()
  })

  it('renders the projects page topbar, project cards and signs out from the avatar menu', async () => {
    const projects = [
      {
        id: 10,
        slug: 'moy-proekt',
        title: 'Мой проект',
        description: 'Описание проекта',
        visibility: 'PRIVATE',
        owner: { id: 1, nickname: 'user', avatarUrl: null },
        members: [{ userId: 2, nickname: 'member', avatarUrl: null, permission: 'READ' }],
        coverUrl: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z'
      }
    ]
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (
        url === 'http://localhost:3001/api/projects' &&
        (!init?.method || init.method === 'GET')
      ) {
        return jsonResponse(projects)
      }
      if (url === 'http://localhost:3001/api/auth/logout') {
        return new Response(null, { status: 204 })
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    setSession(session)
    const wrapper = await mountSuspended(AppPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Проекты')
    expect(wrapper.text()).toContain('Мой проект')
    expect(wrapper.text()).toContain('Описание проекта')
    expect(wrapper.text()).toContain('Приватный')
    expect(wrapper.text()).toContain('Создать проект')
    const createButton = wrapper
      .findAll('button')
      .find((button) => button.text().includes('Создать проект'))
    expect(createButton?.classes()).toContain('cursor-pointer')
    expect(wrapper.text()).not.toContain('На главную')
    expect(wrapper.find('header').exists()).toBe(false)
    expect(wrapper.find('a[href="/app"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/app/project/moy-proekt"]').exists()).toBe(true)

    const trigger = wrapper.get('button[aria-label="Меню пользователя"]')
    expect(trigger.classes()).toContain('cursor-pointer')
    expect(trigger.get('[data-slot="avatar"]').attributes('data-size')).toBe('lg')
    await trigger.trigger('pointerdown', { button: 0, ctrlKey: false })
    await trigger.trigger('click')
    await nextTick()
    await flushPromises()

    const items = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="dropdown-menu-item"]')
    )
    const profileItem = items.find((item) => item.textContent?.includes('Профиль'))
    expect(profileItem).toBeDefined()
    expect(profileItem?.getAttribute('data-disabled')).toBeNull()
    expect(profileItem?.getAttribute('href')).toBe('/app/profile/info')
    const logoutItem = items.find((item) => item.textContent?.includes('Выйти'))
    expect(logoutItem).toBeDefined()

    logoutItem!.click()
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3001/api/auth/logout',
      expect.objectContaining({ method: 'POST' })
    )
    const logoutCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/auth/logout'))
    const init = logoutCall?.[1] as RequestInit
    expect(JSON.parse(String(init.body))).toEqual({ refreshToken: 'refresh-1' })
    expect(getSession()).toBeNull()
    expect(localStorage.getItem(AUTH_STORAGE_KEY)).toBeNull()
    expect(navigateToMock).toHaveBeenCalledWith('/app/login', { replace: true })
    wrapper.unmount()
  })

  it('shows the empty projects state', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse([]))
    )
    setSession(session)
    const wrapper = await mountSuspended(AppPage)
    await flushPromises()

    expect(wrapper.text()).toContain('Пока нет проектов')
    expect(wrapper.text()).toContain('Создать проект')
    wrapper.unmount()
  })
})
