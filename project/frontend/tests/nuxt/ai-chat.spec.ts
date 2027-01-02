import { flushPromises } from '@vue/test-utils'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { h, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DocumentSummary, DocumentSystemKey, DocumentType } from '~~/entities/document'
import type { ProjectDetail } from '~~/entities/project'
import { createApiClient, type ApiClient } from '~~/shared/api'
import { clearSession, setSession } from '~~/shared/session'
import { Select } from '~~/shared/ui'
import {
  approveAiImage,
  createAiChat,
  deleteAiChat,
  getAiChat,
  listAiChats,
  listAiModels,
  rejectAiImage,
  sendAiMessage,
  updateAiChat
} from '~~/widgets/project-shell/api/aiChat.api'
import type {
  AiChatSummary,
  AiMessage,
  AiModel,
  AiStreamEvent,
  AiToolStep
} from '~~/widgets/project-shell/model/aiChat.types'
import { ProjectPageLayout } from '~~/widgets/project-shell'

const { navigateToMock } = vi.hoisted(() => ({ navigateToMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateToMock)

const ownerProject: ProjectDetail = {
  id: 10,
  slug: 'ai-proekt',
  title: 'AI проект',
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

function makeSummary(
  id: number,
  parentId: number | null,
  position: number,
  title: string,
  type: DocumentType = 'NOTE',
  systemKey: DocumentSystemKey | null = null,
  sectionKey: DocumentSystemKey | null = null
): DocumentSummary {
  return {
    id,
    projectId: 10,
    parentId,
    sectionKey,
    position,
    type,
    systemKey,
    title,
    startDate: null,
    endDate: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  }
}

const initialDocuments = [
  makeSummary(-1, null, 0, 'Описание проекта', 'SECTION', 'PROJECT_DESCRIPTION'),
  makeSummary(5, null, 0, 'Заметка', 'NOTE', null, 'PROJECT_DESCRIPTION')
]

const aiModels: AiModel[] = [
  {
    id: 1,
    name: 'DeepSeek V4.1 Flash 1214',
    key: 'deepseek/deepseek-v4.1-flash-1214',
    type: 'TEXT',
    description: 'Быстрая текстовая модель.',
    isDefault: true
  },
  {
    id: 2,
    name: 'DeepSeek V4 Flash',
    key: 'deepseek/deepseek-v4-flash',
    type: 'TEXT',
    description: 'Экономная текстовая модель.',
    isDefault: false
  },
  {
    id: 3,
    name: 'Qwen Image 2.1 Turbo',
    key: 'qwen/qwen-image-2.1-turbo',
    type: 'IMAGE',
    description: 'Быстрая генерация изображений: 600 ₽ за 1M токенов.',
    isDefault: true
  },
  {
    id: 4,
    name: 'Qwen Image 3',
    key: 'qwen/qwen-image-3',
    type: 'IMAGE',
    description: 'Баланс качества и цены: 968.42 ₽ за 1M токенов.',
    isDefault: false
  }
]

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

function apiError(status: number, code: string, message = 'error'): Response {
  return jsonResponse({ statusCode: status, errorCode: code, message }, status)
}

function signIn(): void {
  setSession({
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    user: { id: 1, email: 'user@gmail.com', nickname: 'user', role: 'USER', avatarUrl: null }
  })
}

async function settle(delay = 25): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, delay))
  await flushPromises()
  await nextTick()
}

function setNativeTextarea(element: HTMLTextAreaElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
  setter?.call(element, value)
  element.dispatchEvent(new Event('input', { bubbles: true }))
}

function cleanupOverlays(): void {
  document.querySelectorAll('[data-slot="dialog-content"]').forEach((element) => element.remove())
}

async function mountLayout(
  project: ProjectDetail,
  route: string
): Promise<Awaited<ReturnType<typeof mountSuspended>>> {
  return mountSuspended(ProjectPageLayout, {
    props: {
      project,
      loading: false,
      notFound: false,
      error: null
    },
    slots: {
      default: () => h('div', { 'data-testid': 'page-content' }, 'Контент')
    },
    route
  })
}

describe('workspace AI chat', () => {
  beforeEach(() => {
    localStorage.clear()
    clearSession()
    navigateToMock.mockReset()
  })

  afterEach(() => {
    cleanupOverlays()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    clearSession()
    localStorage.clear()
  })

  it('opens a chat list, switches chats through chat view and deletes a chat from the list', async () => {
    signIn()
    const slug = 'ai-proekt-1'
    const project: ProjectDetail = { ...ownerProject, slug }
    const chats: AiChatSummary[] = [
      {
        id: 11,
        projectId: 10,
        modelId: 1,
        imageModelId: 3,
        title: 'Первый чат',
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-03T10:00:00.000Z'
      },
      {
        id: 12,
        projectId: 10,
        modelId: null,
        imageModelId: null,
        title: 'Второй чат',
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-02T10:00:00.000Z'
      }
    ]
    const firstDetail = {
      ...chats[0],
      messages: [
        {
          id: 101,
          chatId: 11,
          role: 'USER',
          content: 'Привет',
          reasoning: '',
          steps: [],
          createdAt: '2026-01-03T10:00:00.000Z'
        },
        {
          id: 102,
          chatId: 11,
          role: 'ASSISTANT',
          content: 'Готово',
          reasoning: 'Сначала создам планету, потом удалю старую заметку.',
          steps: [
            {
              id: 'call_1',
              name: 'create_document',
              status: 'done',
              input: { sectionKey: 'PROJECT_DESCRIPTION', title: 'Планета', type: 'PLANET' },
              result: { documentId: 20, title: 'Планета' }
            },
            {
              id: 'call_2',
              name: 'delete_document',
              status: 'done',
              input: { documentId: 99 },
              result: { documentId: 99, title: 'Старое' }
            },
            {
              id: 'call_3',
              name: 'delete_document',
              status: 'error',
              input: { documentId: 100 },
              error: { code: 'document_not_found', message: 'Document not found' }
            }
          ],
          createdAt: '2026-01-03T10:00:01.000Z'
        }
      ]
    }
    const deletedRequests: string[] = []
    const updatedModels: unknown[] = []
    let firstDetailRequests = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith(`/projects/${slug}/documents`)) {
        return jsonResponse(initialDocuments)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/models`)) {
        return jsonResponse(aiModels)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/chats`)) {
        return jsonResponse(chats)
      }
      if (method === 'PATCH' && url.endsWith(`/projects/${slug}/ai/chats/11`)) {
        const payload = JSON.parse(String(init?.body))
        updatedModels.push(payload)
        return jsonResponse({
          ...chats[0],
          ...payload,
          updatedAt: '2026-01-03T11:00:00.000Z'
        })
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/chats/11`)) {
        firstDetailRequests += 1
        return jsonResponse(firstDetail)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/chats/12`)) {
        return jsonResponse({ ...chats[1], messages: [] })
      }
      if (method === 'DELETE' && url.endsWith(`/projects/${slug}/ai/chats/12`)) {
        deletedRequests.push(url)
        return new Response(null, { status: 204 })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountLayout(project, `/app/project/${slug}/docs/5`)
    await settle()

    const initialPanel = wrapper.get('#ai-chat-panel')
    expect(initialPanel.exists()).toBe(true)
    expect(initialPanel.attributes('aria-hidden')).toBe('true')
    expect(initialPanel.attributes('inert')).toBeDefined()
    expect(initialPanel.classes()).toContain('w-0')
    expect(initialPanel.classes()).not.toContain('fixed')
    await wrapper.get('button[aria-label="AI-ассистент"]').trigger('click')
    await settle()
    await settle()

    const openPanel = wrapper.get('#ai-chat-panel')
    expect(openPanel.exists()).toBe(true)
    expect(openPanel.attributes('aria-hidden')).toBe('false')
    expect(openPanel.attributes('inert')).toBeUndefined()
    expect(openPanel.classes()).toContain('sm:w-[28rem]')
    expect(openPanel.classes()).toContain('transition-[width]')
    expect(openPanel.classes()).not.toContain('fixed')
    expect(wrapper.text()).toContain('Первый чат')
    expect(wrapper.text()).toContain('Второй чат')
    expect(wrapper.text()).toContain('Новый чат')
    expect(wrapper.text()).not.toContain('Привет')
    expect(firstDetailRequests).toBe(0)

    await wrapper.get('li[data-chat-id="11"] [data-chat-open]').trigger('click')
    await settle()
    await settle()
    expect(wrapper.text()).toContain('Текущий документ: Заметка')
    expect(wrapper.text()).not.toContain('Enter — отправить, Shift+Enter — новая строка')
    expect(wrapper.find('#ai-chat-panel [role="combobox"]').exists()).toBe(false)
    await wrapper.get('button[aria-label="Настройки моделей"]').trigger('click')
    await settle()
    const settings = wrapper.get('#ai-model-settings')
    expect(settings.text()).toContain('Модели чата')
    const panelModelSelects = wrapper
      .findAllComponents(Select)
      .filter((select: { element: Element }) => Boolean(select.element.closest('#ai-chat-panel')))
    expect(panelModelSelects).toHaveLength(2)
    expect(wrapper.get('button[aria-label="Текстовая модель"]').text()).toContain(
      'DeepSeek V4.1 Flash 1214'
    )
    expect(wrapper.get('button[aria-label="Модель изображений"]').text()).toContain(
      'Qwen Image 2.1 Turbo'
    )
    expect(settings.text()).toContain('Быстрая текстовая модель.')
    expect(settings.text()).toContain('600 ₽')
    expect(wrapper.text()).toContain('Привет')
    expect(wrapper.text()).toContain('Готово')
    expect(wrapper.text()).toContain('Создан «Планета»')
    expect(wrapper.text()).toContain('Удалён «Старое»')
    expect(wrapper.text()).toContain('Не удалось удалить «#100»')
    expect(wrapper.text()).toContain('Документ не найден.')
    const documentLink = wrapper.find('a[href="/app/project/ai-proekt-1/docs/20"]')
    expect(documentLink.exists()).toBe(true)
    expect(documentLink.classes()).toContain('no-underline')
    expect(wrapper.get('[data-slot="trace-collapsible-content"]').attributes('data-state')).toBe(
      'closed'
    )
    expect(wrapper.text()).toContain('Размышления')
    const reasoningTrigger = wrapper
      .findAll('button')
      .find((button: { text(): string }) => button.text().includes('Размышления'))
    expect(reasoningTrigger).toBeTruthy()
    await reasoningTrigger!.trigger('click')
    await settle()
    expect(wrapper.get('[data-slot="trace-collapsible-content"]').attributes('data-state')).toBe(
      'open'
    )
    expect(wrapper.text()).toContain('Сначала создам планету, потом удалю старую заметку.')

    panelModelSelects[0]!.vm.$emit('update:modelValue', '2')
    await settle()
    expect(updatedModels).toEqual([{ modelId: 2 }])
    expect(wrapper.get('button[aria-label="Текстовая модель"]').text()).toContain(
      'DeepSeek V4 Flash'
    )
    panelModelSelects[1]!.vm.$emit('update:modelValue', '4')
    await settle()
    expect(updatedModels).toEqual([{ modelId: 2 }, { imageModelId: 4 }])
    expect(wrapper.get('button[aria-label="Модель изображений"]').text()).toContain('Qwen Image 3')
    expect(wrapper.get('#ai-model-settings').text()).toContain('968.42 ₽')

    await wrapper.get('button[aria-label="Назад к чатам"]').trigger('click')
    await settle()
    expect(wrapper.text()).toContain('Первый чат')
    expect(wrapper.text()).toContain('Второй чат')
    expect(wrapper.text()).not.toContain('Готово')

    await wrapper.get('li[data-chat-id="12"] [data-chat-open]').trigger('click')
    await settle()
    await settle()
    expect(wrapper.text()).toContain('Что создадим?')

    await wrapper.get('button[aria-label="Назад к чатам"]').trigger('click')
    await settle()
    await wrapper.get('button[aria-label="Удалить чат «Второй чат»"]').trigger('click')
    await settle()
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog!.textContent).toContain('Удалить чат?')
    expect(dialog!.textContent).toContain('Второй чат')
    const confirm = Array.from(dialog!.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Удалить'
    )
    confirm!.click()
    await settle()
    await settle()

    expect(deletedRequests).toEqual([`http://localhost:3001/api/projects/${slug}/ai/chats/12`])
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(wrapper.text()).toContain('Первый чат')
    expect(wrapper.text()).not.toContain('Второй чат')
    expect(wrapper.text()).not.toContain('Готово')
    expect(firstDetailRequests).toBe(1)

    wrapper.unmount()
  })

  it('hides the AI panel for read-only project members', async () => {
    signIn()
    const slug = 'ai-proekt-read'
    const project: ProjectDetail = {
      ...ownerProject,
      slug,
      isOwner: false,
      myPermission: 'READ'
    }
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith(`/projects/${slug}/documents`)) {
        return jsonResponse(initialDocuments)
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountLayout(project, `/app/project/${slug}/docs/5`)
    await settle()

    expect(wrapper.find('button[aria-label="AI-ассистент"]').exists()).toBe(false)
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/ai/chats'))).toBe(false)

    wrapper.unmount()
  })

  it('creates a chat from the list, streams tool steps, refreshes documents and navigates after deleting the active document', async () => {
    signIn()
    const slug = 'ai-proekt-stream'
    const project: ProjectDetail = { ...ownerProject, slug }
    const createdDocument: DocumentSummary = {
      ...makeSummary(10, null, 1, 'Пустынный мир', 'NOTE', null, 'PROJECT_DESCRIPTION'),
      createdAt: '2026-01-04T10:00:00.000Z',
      updatedAt: '2026-01-04T10:00:00.000Z'
    }
    const encoder = new TextEncoder()
    let streamController: ReadableStreamDefaultController<Uint8Array> | null = null
    let documentsRequests = 0
    let messageBody: unknown = null
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith(`/projects/${slug}/documents`)) {
        documentsRequests += 1
        if (documentsRequests === 1) {
          return jsonResponse(initialDocuments)
        }
        if (documentsRequests === 2) {
          return jsonResponse([...initialDocuments, createdDocument])
        }
        return jsonResponse([initialDocuments[0]!, createdDocument])
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/models`)) {
        return jsonResponse(aiModels)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/chats`)) {
        return jsonResponse([])
      }
      if (method === 'POST' && url.endsWith(`/projects/${slug}/ai/chats`)) {
        return jsonResponse({
          id: 7,
          projectId: 10,
          modelId: 1,
          imageModelId: 3,
          title: '',
          createdAt: '2026-01-04T10:00:00.000Z',
          updatedAt: '2026-01-04T10:00:00.000Z'
        })
      }
      if (method === 'POST' && url.endsWith(`/projects/${slug}/ai/chats/7/messages`)) {
        messageBody = JSON.parse(String(init?.body))
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            streamController = controller
          }
        })
        return new Response(stream, {
          status: 200,
          headers: { 'Content-Type': 'application/x-ndjson' }
        })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountLayout(project, `/app/project/${slug}/docs/5`)
    await settle()
    await wrapper.get('button[aria-label="AI-ассистент"]').trigger('click')
    await settle()

    expect(wrapper.text()).toContain('Пока нет чатов')
    await wrapper
      .findAll('button')
      .find((button: { text(): string }) => button.text().includes('Новый чат'))!
      .trigger('click')
    await settle()
    expect(wrapper.text()).toContain('Что создадим?')
    expect(wrapper.text()).not.toContain('Enter — отправить, Shift+Enter — новая строка')
    await wrapper.get('button[aria-label="Настройки моделей"]').trigger('click')
    await settle()
    const textarea = wrapper.get('textarea')
    setNativeTextarea(textarea.element as HTMLTextAreaElement, 'Создай пустынный мир')
    await nextTick()
    wrapper
      .get('form')
      .element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()

    expect(streamController).not.toBeNull()
    expect(messageBody).toEqual({
      content: 'Создай пустынный мир',
      currentDocumentId: 5
    })
    expect(
      (wrapper.get('button[aria-label="Текстовая модель"]').element as HTMLButtonElement).disabled
    ).toBe(true)

    const send = (value: string): void => {
      streamController!.enqueue(encoder.encode(value))
    }
    const event = (value: AiStreamEvent): string => `${JSON.stringify(value)}\n`
    const chatUpdated: AiStreamEvent = {
      type: 'chat_updated',
      chat: {
        id: 7,
        projectId: 10,
        modelId: 1,
        imageModelId: 3,
        title: 'Создай пустынный мир',
        createdAt: '2026-01-04T10:00:00.000Z',
        updatedAt: '2026-01-04T10:00:01.000Z'
      }
    }
    const userMessage: AiStreamEvent = {
      type: 'user_message',
      message: {
        id: 201,
        chatId: 7,
        role: 'USER',
        content: 'Создай пустынный мир',
        reasoning: '',
        steps: [],
        createdAt: '2026-01-04T10:00:00.000Z'
      }
    }
    const createStep = {
      id: 'call_1',
      name: 'create_document' as const,
      input: { sectionKey: 'PROJECT_DESCRIPTION', title: 'Пустынный мир', type: 'NOTE' }
    }
    const deleteStep = {
      id: 'call_2',
      name: 'delete_document' as const,
      input: { documentId: 5 }
    }

    send(event(chatUpdated))
    send(event(userMessage))
    await settle()
    expect(wrapper.text()).toContain('Создай пустынный мир')
    expect(wrapper.text()).toContain('ИИ работает…')

    send(event({ type: 'reasoning_delta', delta: 'Нужно создать мир ' }))
    send(event({ type: 'reasoning_delta', delta: 'и удалить старую заметку.' }))
    await settle()
    expect(wrapper.text()).toContain('Размышляю…')
    expect(wrapper.text()).toContain('Нужно создать мир и удалить старую заметку.')
    expect(wrapper.get('[data-slot="trace-collapsible-content"]').attributes('data-state')).toBe(
      'open'
    )

    send(
      event({
        type: 'tool_start',
        step: { ...createStep, status: 'running' }
      })
    )
    await settle()
    expect(wrapper.text()).toContain('Создаю «Пустынный мир»…')

    send(
      event({
        type: 'tool_end',
        step: {
          ...createStep,
          status: 'done',
          result: { documentId: 10, title: 'Пустынный мир' }
        }
      })
    )
    send(
      event({
        type: 'tool_start',
        step: { ...deleteStep, status: 'running' }
      })
    )
    await settle()
    await settle()
    expect(wrapper.text()).toContain('Создан «Пустынный мир»')
    expect(documentsRequests).toBe(2)

    send(
      event({
        type: 'tool_end',
        step: {
          ...deleteStep,
          status: 'done',
          result: { documentId: 5, title: 'Заметка' }
        }
      })
    )
    await settle()
    await settle()
    expect(wrapper.text()).toContain('Удалён «Заметка»')
    expect(documentsRequests).toBe(3)
    expect(navigateToMock).toHaveBeenCalledWith(`/app/project/${slug}`)

    const deltaLine = JSON.stringify({
      type: 'assistant_delta',
      delta: '## Итог\n\n**Готово**: мир создан.'
    } satisfies AiStreamEvent)
    send(deltaLine.slice(0, 10))
    send(`${deltaLine.slice(10)}\n`)
    await settle()
    expect(wrapper.find('[data-slot="markdown-content"] h2').text()).toBe('Итог')
    expect(wrapper.find('[data-slot="markdown-content"] strong').text()).toBe('Готово')
    expect(wrapper.text()).toContain('Готово: мир создан.')
    expect(wrapper.find('a[href="/app/project/ai-proekt-stream/docs/10"]').exists()).toBe(true)

    send(
      event({
        type: 'assistant_message',
        message: {
          id: 202,
          chatId: 7,
          role: 'ASSISTANT',
          content: '## Итог\n\n**Готово**: мир создан.',
          reasoning: 'Нужно создать мир и удалить старую заметку.',
          steps: [
            {
              ...createStep,
              status: 'done',
              result: { documentId: 10, title: 'Пустынный мир' }
            },
            {
              ...deleteStep,
              status: 'done',
              result: { documentId: 5, title: 'Заметка' }
            }
          ],
          createdAt: '2026-01-04T10:00:02.000Z'
        }
      })
    )
    streamController!.close()
    await settle()
    await settle()

    expect(wrapper.text()).toContain('Создан «Пустынный мир»')
    expect(wrapper.text()).toContain('Удалён «Заметка»')
    expect(wrapper.text()).toContain('Пустынный мир')
    expect(wrapper.text()).toContain('Размышления')
    expect(wrapper.get('[data-slot="trace-collapsible-content"]').attributes('data-state')).toBe(
      'closed'
    )
    expect(wrapper.find('[data-slot="markdown-content"] h2').text()).toBe('Итог')
    expect(wrapper.find('[data-slot="markdown-content"] strong').text()).toBe('Готово')
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).disabled).toBe(false)
    expect(
      (wrapper.get('button[aria-label="Текстовая модель"]').element as HTMLButtonElement).disabled
    ).toBe(false)

    wrapper.unmount()
  })

  it('shows configuration errors and restores the draft when sending fails', async () => {
    signIn()
    const slug = 'ai-proekt-error'
    const project: ProjectDetail = { ...ownerProject, slug }
    const chats: AiChatSummary[] = [
      {
        id: 9,
        projectId: 10,
        modelId: 1,
        imageModelId: 3,
        title: 'Ошибка',
        createdAt: '2026-01-01T10:00:00.000Z',
        updatedAt: '2026-01-01T10:00:00.000Z'
      }
    ]
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith(`/projects/${slug}/documents`)) {
        return jsonResponse(initialDocuments)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/models`)) {
        return jsonResponse(aiModels)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/chats`)) {
        return jsonResponse(chats)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/chats/9`)) {
        return jsonResponse({ ...chats[0], messages: [] })
      }
      if (method === 'POST' && url.endsWith(`/projects/${slug}/ai/chats/9/messages`)) {
        return apiError(503, 'ai_not_configured', 'AI provider is not configured')
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountLayout(project, `/app/project/${slug}/docs/5`)
    await settle()
    await wrapper.get('button[aria-label="AI-ассистент"]').trigger('click')
    await settle()
    await settle()
    await wrapper.get('li[data-chat-id="9"] [data-chat-open]').trigger('click')
    await settle()
    await settle()

    const textarea = wrapper.get('textarea')
    setNativeTextarea(textarea.element as HTMLTextAreaElement, 'Сделай мир')
    await nextTick()
    wrapper
      .get('form')
      .element.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    await settle()

    expect(wrapper.text()).toContain(
      'ИИ не настроен. Попросите администратора задать PROXYAPI_API_KEY.'
    )
    expect((wrapper.get('textarea').element as HTMLTextAreaElement).value).toBe('Сделай мир')

    wrapper.unmount()
  })

  it('confirms image generation through an Item, approves it and reloads the affected document', async () => {
    signIn()
    const slug = 'ai-proekt-image'
    const project: ProjectDetail = { ...ownerProject, slug }
    const chat: AiChatSummary = {
      id: 21,
      projectId: 10,
      modelId: 1,
      imageModelId: 3,
      title: 'Портрет персонажа',
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-02T10:00:00.000Z'
    }
    const pendingStep: AiToolStep = {
      id: 'call_image',
      name: 'generate_image',
      status: 'pending',
      input: {
        documentId: 5,
        prompt: 'Портрет героини в рабочем скафандре, мягкий свет',
        alt: 'Портрет героини'
      },
      result: {
        documentId: 5,
        title: 'Заметка',
        generationId: 42,
        modelName: 'Qwen Image 2.1 Turbo'
      }
    }
    const assistantMessage: AiMessage = {
      id: 301,
      chatId: 21,
      role: 'ASSISTANT',
      content: 'Запрос на изображение ждёт подтверждения.',
      reasoning: '',
      steps: [pendingStep],
      createdAt: '2026-01-02T10:00:01.000Z'
    }
    const completedStep: AiToolStep = {
      ...pendingStep,
      status: 'done',
      result: {
        ...pendingStep.result,
        imageId: 77,
        url: '/api/document-images/77'
      }
    }
    let documentsRequests = 0
    let approveRequests = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith(`/projects/${slug}/documents`)) {
        documentsRequests += 1
        return jsonResponse(initialDocuments)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/models`)) {
        return jsonResponse(aiModels)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/chats`)) {
        return jsonResponse([chat])
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/chats/21`)) {
        return jsonResponse({ ...chat, messages: [assistantMessage] })
      }
      if (
        method === 'POST' &&
        url.endsWith(`/projects/${slug}/ai/chats/21/image-generations/42/approve`)
      ) {
        approveRequests += 1
        return jsonResponse({
          generation: {
            id: 42,
            chatId: 21,
            messageId: 301,
            imageModelId: 3,
            stepId: 'call_image',
            documentId: 5,
            prompt: pendingStep.input.prompt,
            alt: 'Портрет героини',
            status: 'APPROVED',
            imageId: 77,
            errorCode: null,
            createdAt: '2026-01-02T10:00:01.000Z',
            updatedAt: '2026-01-02T10:00:03.000Z'
          },
          message: { ...assistantMessage, steps: [completedStep] }
        })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountLayout(project, `/app/project/${slug}/docs/5`)
    await settle()
    await wrapper.get('button[aria-label="AI-ассистент"]').trigger('click')
    await settle()
    await settle()
    await wrapper.get('li[data-chat-id="21"] [data-chat-open]').trigger('click')
    await settle()
    await settle()

    expect(wrapper.text()).toContain('Ждёт подтверждения: Заметка')
    const confirmation = wrapper.get('[data-slot="image-confirmation"]')
    expect(confirmation.attributes('data-generation-id')).toBe('42')
    expect(confirmation.text()).toContain('Создать изображение для «Заметка»?')
    expect(confirmation.text()).toContain('Qwen Image 2.1 Turbo')
    expect(confirmation.text()).toContain('Портрет героини в рабочем скафандре, мягкий свет')
    expect(confirmation.get('[data-image-reject]').text()).toContain('Отклонить')
    expect(confirmation.get('[data-image-approve]').text()).toContain('Подтвердить')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)

    await confirmation.get('[data-image-approve]').trigger('click')
    await settle()
    await settle()

    expect(approveRequests).toBe(1)
    expect(documentsRequests).toBe(2)
    expect(wrapper.find('[data-slot="image-confirmation"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Изображение добавлено в «Заметка»')
    expect(wrapper.find(`a[href="/app/project/${slug}/docs/5"]`).exists()).toBe(true)
    wrapper.unmount()
  })

  it('rejects a pending image request without reloading documents', async () => {
    signIn()
    const slug = 'ai-proekt-image-reject'
    const project: ProjectDetail = { ...ownerProject, slug }
    const chat: AiChatSummary = {
      id: 22,
      projectId: 10,
      modelId: 1,
      imageModelId: 4,
      title: 'Отклонённое изображение',
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-02T10:00:00.000Z'
    }
    const pendingStep: AiToolStep = {
      id: 'call_image_reject',
      name: 'generate_image',
      status: 'pending',
      input: {
        documentId: 5,
        prompt: 'Тёмный портрет',
        alt: 'Тёмный портрет'
      },
      result: {
        documentId: 5,
        title: 'Заметка',
        generationId: 43,
        modelName: 'Qwen Image 3'
      }
    }
    const assistantMessage: AiMessage = {
      id: 302,
      chatId: 22,
      role: 'ASSISTANT',
      content: 'Запрос ждёт подтверждения.',
      reasoning: '',
      steps: [pendingStep],
      createdAt: '2026-01-02T10:00:01.000Z'
    }
    const rejectedStep: AiToolStep = {
      id: pendingStep.id,
      name: pendingStep.name,
      status: 'error',
      input: pendingStep.input,
      error: { code: 'image_generation_rejected', message: 'The user denied image generation' }
    }
    let documentsRequests = 0
    let rejectRequests = 0
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith(`/projects/${slug}/documents`)) {
        documentsRequests += 1
        return jsonResponse(initialDocuments)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/models`)) {
        return jsonResponse(aiModels)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/chats`)) {
        return jsonResponse([chat])
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/chats/22`)) {
        return jsonResponse({ ...chat, messages: [assistantMessage] })
      }
      if (
        method === 'POST' &&
        url.endsWith(`/projects/${slug}/ai/chats/22/image-generations/43/reject`)
      ) {
        rejectRequests += 1
        return jsonResponse({
          generation: {
            id: 43,
            chatId: 22,
            messageId: 302,
            imageModelId: 4,
            stepId: 'call_image_reject',
            documentId: 5,
            prompt: 'Тёмный портрет',
            alt: 'Тёмный портрет',
            status: 'REJECTED',
            imageId: null,
            errorCode: null,
            createdAt: '2026-01-02T10:00:01.000Z',
            updatedAt: '2026-01-02T10:00:03.000Z'
          },
          message: { ...assistantMessage, steps: [rejectedStep] }
        })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountLayout(project, `/app/project/${slug}/docs/5`)
    await settle()
    await wrapper.get('button[aria-label="AI-ассистент"]').trigger('click')
    await settle()
    await settle()
    await wrapper.get('li[data-chat-id="22"] [data-chat-open]').trigger('click')
    await settle()
    await settle()

    await wrapper.get('[data-image-reject]').trigger('click')
    await settle()
    await settle()

    expect(rejectRequests).toBe(1)
    expect(documentsRequests).toBe(1)
    expect(wrapper.find('[data-slot="image-confirmation"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Вы отклонили генерацию изображения.')

    wrapper.unmount()
  })

  it('shows a localized error when a generated image exceeds the 20 MB limit', async () => {
    signIn()
    const slug = 'ai-proekt-image-too-large'
    const project: ProjectDetail = { ...ownerProject, slug }
    const chat: AiChatSummary = {
      id: 23,
      projectId: 10,
      modelId: 1,
      imageModelId: 3,
      title: 'Слишком большое изображение',
      createdAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-02T10:00:00.000Z'
    }
    const failedStep: AiToolStep = {
      id: 'call_image_too_large',
      name: 'generate_image',
      status: 'error',
      input: {
        documentId: 5,
        prompt: 'Очень детализированный портрет',
        alt: 'Портрет'
      },
      error: {
        code: 'document_image_too_large',
        message: 'Generated image must not exceed 20 MB'
      }
    }
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith(`/projects/${slug}/documents`)) {
        return jsonResponse(initialDocuments)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/models`)) {
        return jsonResponse(aiModels)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/chats`)) {
        return jsonResponse([chat])
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/ai/chats/23`)) {
        return jsonResponse({
          ...chat,
          messages: [
            {
              id: 303,
              chatId: 23,
              role: 'ASSISTANT',
              content: 'Не удалось создать изображение.',
              reasoning: '',
              steps: [failedStep],
              createdAt: '2026-01-02T10:00:01.000Z'
            }
          ]
        })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountLayout(project, `/app/project/${slug}/docs/5`)
    await settle()
    await wrapper.get('button[aria-label="AI-ассистент"]').trigger('click')
    await settle()
    await settle()
    await wrapper.get('li[data-chat-id="23"] [data-chat-open]').trigger('click')
    await settle()
    await settle()

    expect(wrapper.text()).toContain('Сгенерированное изображение больше 20 МБ.')

    wrapper.unmount()
  })
})

describe('AI chat API helpers', () => {
  it('calls chat endpoints and streams messages through the API client', async () => {
    const encoder = new TextEncoder()
    const requests: Array<{ url: string; init?: RequestInit }> = []
    const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      requests.push({ url, init })
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith('/ai/models')) {
        return jsonResponse(aiModels)
      }
      if (method === 'GET' && url.endsWith('/ai/chats')) {
        return jsonResponse([
          {
            id: 1,
            projectId: 2,
            modelId: 1,
            imageModelId: 3,
            title: 'Чат',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z'
          }
        ])
      }
      if (method === 'POST' && url.endsWith('/ai/chats')) {
        return jsonResponse({
          id: 2,
          projectId: 2,
          modelId: 2,
          imageModelId: 3,
          title: '',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z'
        })
      }
      if (method === 'PATCH' && url.endsWith('/ai/chats/1')) {
        const payload = JSON.parse(String(init?.body))
        return jsonResponse({
          id: 1,
          projectId: 2,
          modelId: 2,
          imageModelId: 3,
          title: 'Чат',
          ...payload,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:01.000Z'
        })
      }
      if (method === 'POST' && url.endsWith('/ai/chats/1/image-generations/42/approve')) {
        return jsonResponse({
          generation: {
            id: 42,
            chatId: 1,
            messageId: 2,
            imageModelId: 3,
            stepId: 'call_image',
            documentId: 5,
            prompt: 'Портрет',
            alt: 'Портрет',
            status: 'APPROVED',
            imageId: 77,
            errorCode: null,
            createdAt: '2026-01-01T00:00:02.000Z',
            updatedAt: '2026-01-01T00:00:03.000Z'
          },
          message: null
        })
      }
      if (method === 'POST' && url.endsWith('/ai/chats/1/image-generations/42/reject')) {
        return jsonResponse({
          generation: {
            id: 42,
            chatId: 1,
            messageId: 2,
            imageModelId: 3,
            stepId: 'call_image',
            documentId: 5,
            prompt: 'Портрет',
            alt: 'Портрет',
            status: 'REJECTED',
            imageId: null,
            errorCode: null,
            createdAt: '2026-01-01T00:00:02.000Z',
            updatedAt: '2026-01-01T00:00:03.000Z'
          },
          message: null
        })
      }
      if (method === 'GET' && url.endsWith('/ai/chats/1')) {
        return jsonResponse({
          id: 1,
          projectId: 2,
          modelId: 1,
          imageModelId: 3,
          title: 'Чат',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          messages: []
        })
      }
      if (method === 'DELETE' && url.endsWith('/ai/chats/1')) {
        return new Response(null, { status: 204 })
      }
      if (method === 'POST' && url.endsWith('/ai/chats/1/messages')) {
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              encoder.encode(`${JSON.stringify({ type: 'assistant_delta', delta: 'ok' })}\n`)
            )
            controller.close()
          }
        })
        return new Response(stream, { status: 200 })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    const api: ApiClient = createApiClient({
      baseUrl: 'http://localhost:3001/api',
      fetchFn: fetchFn as unknown as typeof fetch
    })

    await expect(listAiModels(api, 'proekt')).resolves.toEqual(aiModels)
    await expect(listAiChats(api, 'proekt')).resolves.toHaveLength(1)
    await expect(createAiChat(api, 'proekt', { modelId: 2 })).resolves.toMatchObject({
      id: 2,
      modelId: 2,
      title: ''
    })
    await expect(updateAiChat(api, 'proekt', 1, { modelId: 2 })).resolves.toMatchObject({
      id: 1,
      modelId: 2
    })
    await expect(updateAiChat(api, 'proekt', 1, { imageModelId: 4 })).resolves.toMatchObject({
      id: 1,
      imageModelId: 4
    })
    await expect(approveAiImage(api, 'proekt', 1, 42)).resolves.toMatchObject({
      generation: { status: 'APPROVED' }
    })
    await expect(rejectAiImage(api, 'proekt', 1, 42)).resolves.toMatchObject({
      generation: { status: 'REJECTED' }
    })
    await expect(getAiChat(api, 'proekt', 1)).resolves.toMatchObject({ id: 1, messages: [] })
    await expect(deleteAiChat(api, 'proekt', 1)).resolves.toBeUndefined()
    const events: AiStreamEvent[] = []
    await sendAiMessage(api, 'proekt', 1, { content: 'Привет', currentDocumentId: 5 }, (event) => {
      events.push(event)
    })
    expect(events).toEqual([{ type: 'assistant_delta', delta: 'ok' }])
    expect(requests.at(-1)?.url).toBe(
      'http://localhost:3001/api/projects/proekt/ai/chats/1/messages'
    )
    expect(requests.at(-1)?.init?.body).toBe(
      JSON.stringify({ content: 'Привет', currentDocumentId: 5 })
    )
    expect(
      requests
        .filter((request) => request.init?.method === 'PATCH')
        .map((request) => request.init?.body)
    ).toEqual([JSON.stringify({ modelId: 2 }), JSON.stringify({ imageModelId: 4 })])
    expect(
      requests.find((request) => request.url.endsWith('/ai/chats/1/image-generations/42/approve'))
        ?.init?.method
    ).toBe('POST')
    expect(
      requests.find((request) => request.url.endsWith('/ai/chats/1/image-generations/42/reject'))
        ?.init?.method
    ).toBe('POST')
  })
})
