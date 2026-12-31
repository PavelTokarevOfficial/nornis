import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ProjectCard,
  type ProjectDetail,
  type ProjectMemberSummary,
  type ProjectMembersResponse,
  type ProjectSummary
} from '~~/entities/project'
import { CreateProjectDialog } from '~~/pages/projects'
import { ProjectMembersPanel } from '~~/pages/project-members'
import { ProjectSettingsForm } from '~~/pages/project-settings'
import { clearSession, setSession } from '~~/shared/session'
import { Select } from '~~/shared/ui'

const ownerProject: ProjectDetail = {
  id: 10,
  slug: 'moy-proekt',
  title: 'Мой проект',
  description: 'Описание проекта',
  visibility: 'PUBLIC',
  owner: { id: 1, nickname: 'user', avatarUrl: null },
  members: [{ userId: 2, nickname: 'anna', avatarUrl: null, permission: 'READ' }],
  coverUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  isOwner: true,
  myPermission: null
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

function setNativeValue(element: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const prototype =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set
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
    '[data-slot="dropdown-menu-content"]',
    '[data-slot="select-content"]'
  ]) {
    document.querySelectorAll(selector).forEach((element) => element.remove())
  }
}

function signIn(): void {
  setSession({
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    user: { id: 1, email: 'user@gmail.com', nickname: 'user', role: 'USER', avatarUrl: null }
  })
}

describe('project UI', () => {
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
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    cleanupOverlays()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    clearSession()
    localStorage.clear()
  })

  it('renders a project card with cover placeholder, details, visibility and members', async () => {
    const project: ProjectSummary = { ...ownerProject, visibility: 'PRIVATE' }
    const wrapper = await mountSuspended(ProjectCard, { props: { project } })

    expect(wrapper.attributes('href')).toBe('/app/project/moy-proekt')
    expect(wrapper.text()).toContain('Мой проект')
    expect(wrapper.text()).toContain('Описание проекта')
    expect(wrapper.text()).toContain('Приватный')
    expect(wrapper.text()).toContain('user')
    expect(wrapper.text()).toContain('AN')
    expect(wrapper.find('.aspect-video').exists()).toBe(true)
    expect(wrapper.find('img').exists()).toBe(false)

    wrapper.unmount()
  })

  it('renders member avatars with authenticated images and hover tooltips', async () => {
    signIn()
    const project: ProjectSummary = {
      ...ownerProject,
      owner: { id: 1, nickname: 'user', avatarUrl: '/users/1/avatar?v=2' },
      members: [
        {
          userId: 2,
          nickname: 'anna',
          avatarUrl: '/users/2/avatar?v=3',
          permission: 'READ'
        },
        { userId: 3, nickname: 'anton', avatarUrl: null, permission: 'READ' },
        { userId: 4, nickname: 'alice', avatarUrl: null, permission: 'READ' },
        { userId: 5, nickname: 'alex', avatarUrl: null, permission: 'READ' },
        { userId: 6, nickname: 'andrew', avatarUrl: null, permission: 'READ' }
      ]
    }
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/avatar?v=2') || url.endsWith('/avatar?v=3')) {
        return new Response(new Blob(['image'], { type: 'image/png' }), {
          status: 200,
          headers: { 'Content-Type': 'image/png' }
        })
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(window.HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
    vi.spyOn(window.HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(1)

    const wrapper = await mountSuspended(ProjectCard, { props: { project } })
    await settle()

    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3001/api/users/1/avatar?v=2',
      expect.anything()
    )
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3001/api/users/2/avatar?v=3',
      expect.anything()
    )
    expect(wrapper.findAll('img')).toHaveLength(2)
    expect(wrapper.text()).toContain('+2')

    function pointerMove(element: Element): void {
      const event = new Event('pointermove')
      Object.defineProperty(event, 'pointerType', { value: 'mouse' })
      element.dispatchEvent(event)
    }

    const trigger = wrapper.get('[aria-label="user"]')
    pointerMove(trigger.element)
    await settle()

    const tooltipTexts = (): string[] =>
      Array.from(document.body.querySelectorAll('[data-slot="tooltip-content"]')).map(
        (element) => element.textContent ?? ''
      )
    expect(tooltipTexts().some((text) => text.includes('user'))).toBe(true)

    const overflowTrigger = wrapper.get('[data-slot="avatar-group-count"]').element.parentElement!
    pointerMove(overflowTrigger)
    await settle()

    expect(tooltipTexts().some((text) => text.includes('alex, andrew'))).toBe(true)
    trigger.element.dispatchEvent(new FocusEvent('focus'))
    await settle()
    expect(tooltipTexts().some((text) => text.includes('user'))).toBe(true)
    wrapper.unmount()
  })

  it('creates a project through the dialog with validation and multipart cover upload', async () => {
    signIn()
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.method).toBe('POST')
      return jsonResponse(ownerProject, 201)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(CreateProjectDialog)
    await wrapper.get('button').trigger('click')
    await nextTick()
    await flushPromises()

    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')
    expect(dialog).not.toBeNull()
    const form = dialog!.querySelector('form')!

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(dialog!.textContent).toContain('Введите название.')
    expect(fetchMock).not.toHaveBeenCalled()

    const titleInput = form.querySelector<HTMLInputElement>('input:not([type="file"])')!
    const description = form.querySelector<HTMLTextAreaElement>('textarea')!
    const fileInput = form.querySelector<HTMLInputElement>('input[type="file"]')!
    setNativeValue(titleInput, 'Мой проект')
    setNativeValue(description, 'Описание проекта')

    const privateRadio = dialog!.querySelector<HTMLElement>('#create-visibility-private')
    privateRadio?.click()
    await nextTick()

    const tooLarge = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'big.png', {
      type: 'image/png'
    })
    setFile(fileInput, tooLarge)
    await nextTick()
    expect(dialog!.textContent).toContain('Файл больше 10 МБ.')
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(fetchMock).not.toHaveBeenCalled()

    const cover = new File(['image'], 'cover.webp', { type: 'image/webp' })
    setFile(fileInput, cover)
    await nextTick()
    expect(dialog!.textContent).not.toContain('Файл больше 10 МБ.')

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(call[0]).toBe('http://localhost:3001/api/projects')
    expect(new Headers(call[1].headers).get('Authorization')).toBe('Bearer access-1')
    expect(new Headers(call[1].headers).has('Content-Type')).toBe(false)
    const body = call[1].body as FormData
    expect(body.get('title')).toBe('Мой проект')
    expect(body.get('description')).toBe('Описание проекта')
    expect(body.get('visibility')).toBe('PRIVATE')
    const sentCover = body.get('cover')
    expect(sentCover).toBeInstanceOf(File)
    expect((sentCover as File).name).toBe('cover.webp')
    expect((sentCover as File).type).toBe('image/webp')
    expect(wrapper.emitted('created')?.[0]?.[0]).toEqual(ownerProject)

    wrapper.unmount()
  })

  it('maps oversized cover responses to the localized size error', async () => {
    signIn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => apiError(413, 'payload_too_large', 'Payload too large'))
    )

    const createWrapper = await mountSuspended(CreateProjectDialog)
    await createWrapper.get('button').trigger('click')
    await nextTick()
    await flushPromises()
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
    const form = dialog.querySelector('form')!
    setNativeValue(
      form.querySelector<HTMLInputElement>('input:not([type="file"])')!,
      'Большая обложка'
    )
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(dialog.textContent).toContain('Файл больше 10 МБ.')
    createWrapper.unmount()
    cleanupOverlays()

    const settingsWrapper = await mountSuspended(ProjectSettingsForm, {
      props: { project: ownerProject }
    })
    settingsWrapper
      .get('form')
      .element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(settingsWrapper.text()).toContain('Файл больше 10 МБ.')
    settingsWrapper.unmount()
  })

  it('saves project settings and surfaces slug validation and collision errors', async () => {
    signIn()
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(apiError(409, 'slug_taken', 'Slug is already taken'))
      .mockResolvedValueOnce(
        jsonResponse({
          ...ownerProject,
          title: 'Новое название',
          description: 'Новое описание',
          visibility: 'PRIVATE',
          slug: 'novoe-nazvanie'
        })
      )
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(ProjectSettingsForm, {
      props: { project: ownerProject }
    })
    const form = wrapper.get('form')
    const [titleInput, slugInput] = form
      .findAll<HTMLInputElement>('input:not([type="file"])')
      .map((input) => input.element)
    const description = form.get<HTMLTextAreaElement>('textarea').element

    setNativeValue(slugInput!, 'Bad Slug')
    form.element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(wrapper.text()).toContain('Только строчные латинские буквы')
    expect(fetchMock).not.toHaveBeenCalled()

    setNativeValue(titleInput!, 'Новое название')
    setNativeValue(description, 'Новое описание')
    setNativeValue(slugInput!, 'zanyatyj-slug')
    await wrapper.get('#settings-visibility-private').trigger('click')
    form.element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const firstCall = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(firstCall[0]).toBe('http://localhost:3001/api/projects/moy-proekt')
    expect(firstCall[1].method).toBe('PATCH')
    const firstBody = firstCall[1].body as FormData
    expect(firstBody.get('title')).toBe('Новое название')
    expect(firstBody.get('description')).toBe('Новое описание')
    expect(firstBody.get('visibility')).toBe('PRIVATE')
    expect(firstBody.get('slug')).toBe('zanyatyj-slug')
    expect(wrapper.text()).toContain('Этот слаг уже занят.')

    setNativeValue(slugInput!, 'novoe-nazvanie')
    form.element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const emitted = wrapper.emitted('updated')?.[0]?.[0] as ProjectDetail
    expect(emitted.slug).toBe('novoe-nazvanie')
    expect(emitted.isOwner).toBe(true)

    wrapper.unmount()
  })

  it('manages members with nickname suggestions, permission updates and removal', async () => {
    signIn()
    const members: ProjectMembersResponse = {
      owner: { id: 1, nickname: 'user', avatarUrl: null },
      members: [{ userId: 2, nickname: 'anna', avatarUrl: null, permission: 'READ' }]
    }
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url.endsWith('/projects/moy-proekt/members') && method === 'GET') {
        return jsonResponse(members)
      }
      if (url.includes('/users/search?q=an') && method === 'GET') {
        return jsonResponse([
          { id: 3, nickname: 'anna' },
          { id: 4, nickname: 'anton' }
        ])
      }
      if (url.endsWith('/projects/moy-proekt/members') && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as {
          nickname: string
          permission: 'READ' | 'EDIT'
        }
        expect(body).toEqual({ nickname: 'anton', permission: 'EDIT' })
        return jsonResponse(
          {
            userId: 4,
            nickname: 'anton',
            avatarUrl: null,
            permission: 'EDIT'
          } satisfies ProjectMemberSummary,
          201
        )
      }
      if (url.endsWith('/projects/moy-proekt/members/2') && method === 'PATCH') {
        expect(JSON.parse(String(init?.body))).toEqual({ permission: 'EDIT' })
        return jsonResponse({ userId: 2, nickname: 'anna', avatarUrl: null, permission: 'EDIT' })
      }
      if (url.endsWith('/projects/moy-proekt/members/2') && method === 'DELETE') {
        return new Response(null, { status: 204 })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(ProjectMembersPanel, { props: { slug: 'moy-proekt' } })
    await flushPromises()

    expect(wrapper.text()).toContain('user')
    expect(wrapper.text()).toContain('Владелец')
    expect(wrapper.text()).toContain('anna')

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).not.toContain('Удалить')
    expect(rows[0]!.find('[role="combobox"]').exists()).toBe(false)
    expect(rows[1]!.text()).toContain('Удалить')
    expect(rows[1]!.find('[role="combobox"]').exists()).toBe(true)

    const nicknameInput = wrapper.get<HTMLInputElement>('input').element
    setNativeValue(nicknameInput, 'an')
    await new Promise((resolve) => setTimeout(resolve, 300))
    await flushPromises()

    const suggestions = wrapper.findAll('li button')
    expect(suggestions.map((item) => item.text())).toEqual(['anna', 'anton'])

    await suggestions[1]!.trigger('click')
    await nextTick()
    expect(nicknameInput.value).toBe('anton')

    const editRadio = wrapper.get('#new-member-edit')
    await editRadio.trigger('click')
    wrapper
      .get('form')
      .element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()

    expect(wrapper.text()).toContain('anton')
    const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')
    expect(postCall).toBeDefined()

    const permissionSelects = wrapper.findAllComponents(Select)
    expect(permissionSelects).toHaveLength(2)
    permissionSelects[0]!.vm.$emit('update:modelValue', 'EDIT')
    await settle()

    const patchCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')
    expect(patchCall).toBeDefined()
    expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({ permission: 'EDIT' })

    const annaRow = wrapper.findAll('tbody tr')[1]!
    const removeButton = annaRow
      .findAll('button')
      .find((button) => button.text().includes('Удалить'))
    expect(removeButton).toBeDefined()
    await removeButton!.trigger('click')
    await settle()

    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true)
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(wrapper.text()).not.toContain('anna')

    wrapper.unmount()
  })
})
