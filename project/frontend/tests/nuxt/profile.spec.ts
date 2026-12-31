import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChangePasswordForm, ProfileInfoForm, ProfileInfoPage } from '~~/pages/profile'
import { clearSession, getSession, setSession, type AuthUser } from '~~/shared/session'

vi.mock('vue-advanced-cropper', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    Cropper: defineComponent({
      name: 'Cropper',
      setup(_props, { expose }) {
        const canvas = document.createElement('canvas')
        canvas.width = 640
        canvas.height = 640
        expose({
          getResult: () => ({ canvas })
        })
        return () => h('div', { 'data-testid': 'cropper' })
      }
    })
  }
})

const USER: AuthUser = {
  id: 1,
  email: 'user@gmail.com',
  nickname: 'user',
  role: 'USER',
  avatarUrl: null
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

function apiError(status: number, code: string, message = 'error'): Response {
  return jsonResponse({ statusCode: status, errorCode: code, message }, status)
}

function setNativeValue(element: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(element, value)
  element.dispatchEvent(new Event('input', { bubbles: true }))
}

function setFile(input: HTMLInputElement, file: File): void {
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: [file]
  })
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 25))
  await flushPromises()
  await nextTick()
}

function cleanupOverlays(): void {
  for (const selector of [
    '[data-slot="dialog-content"]',
    '[data-slot="dropdown-menu-content"]'
  ]) {
    document.querySelectorAll(selector).forEach((element) => element.remove())
  }
}

function signIn(): void {
  setSession({
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    user: { ...USER }
  })
}

describe('profile UI', () => {
  beforeEach(() => {
    localStorage.clear()
    clearSession()
    const OriginalURL = globalThis.URL
    vi.stubGlobal(
      'URL',
      class extends OriginalURL {
        static override createObjectURL = () => 'blob:preview'
        static override revokeObjectURL = () => {}
      }
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn()
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (callback) {
      callback(new Blob(['cropped'], { type: 'image/png' }))
    })
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    cleanupOverlays()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    clearSession()
    localStorage.clear()
  })

  it('renders the profile shell with active info navigation outside the project sidebar', async () => {
    signIn()
    const wrapper = await mountSuspended(ProfileInfoPage, {
      route: '/app/profile/info'
    })
    await settle()

    const activeLink = wrapper.get('a[aria-current="page"]')
    expect(activeLink.attributes('href')).toBe('/app/profile/info')
    expect(activeLink.text()).toContain('Информация о пользователе')
    expect(wrapper.find('[data-slot="sidebar"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Смена пароля')
    wrapper.unmount()
  })

  it('updates nickname without password and requires current password for email changes', async () => {
    signIn()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ ...USER, nickname: 'newnick' }))
      .mockResolvedValueOnce(apiError(400, 'invalid_current_password'))
      .mockResolvedValueOnce(jsonResponse({ ...USER, nickname: 'newnick', email: 'new@example.com' }))
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(ProfileInfoForm, {
      props: { user: { ...USER } }
    })
    expect(wrapper.text()).toContain('Пользователь')
    expect(wrapper.text()).not.toContain('Администратор')

    const form = wrapper.get('form')
    const nicknameInput = wrapper.get<HTMLInputElement>('input[autocomplete="nickname"]')
    const emailInput = wrapper.get<HTMLInputElement>('input[autocomplete="email"]')

    setNativeValue(nicknameInput.element, 'newnick')
    form.element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const firstCall = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(firstCall[0]).toBe('http://localhost:3001/api/users/me')
    expect(firstCall[1].method).toBe('PATCH')
    expect(JSON.parse(String(firstCall[1].body))).toEqual({
      nickname: 'newnick',
      email: 'user@gmail.com'
    })
    expect(getSession()?.user.nickname).toBe('newnick')
    expect(wrapper.text()).toContain('Профиль обновлён.')

    setNativeValue(emailInput.element, 'new@example.com')
    await nextTick()
    expect(wrapper.find('input[autocomplete="current-password"]').exists()).toBe(true)

    form.element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(wrapper.text()).toContain('Введите текущий пароль для смены email.')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const currentPasswordInput = wrapper.get<HTMLInputElement>(
      'input[autocomplete="current-password"]'
    )
    setNativeValue(currentPasswordInput.element, 'wrong password')
    form.element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const secondCall = fetchMock.mock.calls[1] as unknown as [string, RequestInit]
    expect(JSON.parse(String(secondCall[1].body))).toEqual({
      nickname: 'newnick',
      email: 'new@example.com',
      currentPassword: 'wrong password'
    })
    expect(wrapper.text()).toContain('Неверный текущий пароль.')

    setNativeValue(currentPasswordInput.element, 'correct password')
    form.element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(getSession()?.user.email).toBe('new@example.com')
    wrapper.unmount()
  })

  it('maps nickname and email uniqueness conflicts to field errors', async () => {
    signIn()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(apiError(409, 'nickname_taken'))
      .mockResolvedValueOnce(apiError(409, 'email_taken'))
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(ProfileInfoForm, {
      props: { user: { ...USER } }
    })
    const form = wrapper.get('form')
    const nicknameInput = wrapper.get<HTMLInputElement>('input[autocomplete="nickname"]')
    const emailInput = wrapper.get<HTMLInputElement>('input[autocomplete="email"]')

    setNativeValue(nicknameInput.element, 'taken')
    form.element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(wrapper.text()).toContain('Этот никнейм уже занят.')

    setNativeValue(emailInput.element, 'taken@example.com')
    await nextTick()
    const passwordInput = wrapper.get<HTMLInputElement>('input[autocomplete="current-password"]')
    setNativeValue(passwordInput.element, 'current password')
    form.element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(wrapper.text()).toContain('Этот email уже занят.')
    wrapper.unmount()
  })

  it('changes password with confirmation and without the current password', async () => {
    signIn()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ ...USER }))
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(ChangePasswordForm)
    const form = wrapper.get('form')
    const [passwordInput, confirmInput] = wrapper
      .findAll<HTMLInputElement>('input[type="password"]')
      .map((input) => input.element)

    setNativeValue(passwordInput!, 'new password')
    setNativeValue(confirmInput!, 'different password')
    form.element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()

    expect(wrapper.text()).toContain('Пароли не совпадают.')
    expect(fetchMock).not.toHaveBeenCalled()

    setNativeValue(confirmInput!, 'new password')
    form.element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(call[0]).toBe('http://localhost:3001/api/users/me')
    expect(call[1].method).toBe('PATCH')
    expect(JSON.parse(String(call[1].body))).toEqual({ password: 'new password' })
    expect(wrapper.text()).toContain('Пароль изменён.')
    wrapper.unmount()
  })

  it('validates avatar files and uploads a cropped square image', async () => {
    signIn()
    const updatedUser: AuthUser = { ...USER, avatarUrl: '/users/1/avatar?v=2' }
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse(updatedUser))
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(ProfileInfoForm, {
      props: { user: { ...USER } }
    })
    const fileInput = wrapper.get<HTMLInputElement>('input[type="file"]')

    setFile(
      fileInput.element,
      new File(['not an image'], 'notes.txt', { type: 'text/plain' })
    )
    await nextTick()
    expect(wrapper.text()).toContain('Выберите файл изображения.')
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()

    setFile(
      fileInput.element,
      new File(['image'], 'photo.webp', { type: 'image/webp' })
    )
    await settle()
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog!.textContent).toContain('Обрезка аватара')

    const confirmButton = Array.from(dialog!.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Сохранить аватар')
    )
    expect(confirmButton).toBeDefined()
    confirmButton!.click()
    await settle()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(call[0]).toBe('http://localhost:3001/api/users/me/avatar')
    expect(call[1].method).toBe('PUT')
    expect(new Headers(call[1].headers).get('Authorization')).toBe('Bearer access-1')
    const body = call[1].body as FormData
    const avatar = body.get('avatar')
    expect(avatar).toBeInstanceOf(File)
    expect((avatar as File).name).toBe('avatar.png')
    expect((avatar as File).type).toBe('image/png')
    expect(getSession()?.user.avatarUrl).toBe('/users/1/avatar?v=2')
    expect(wrapper.text()).toContain('Аватар обновлён.')
    wrapper.unmount()
  })
})
