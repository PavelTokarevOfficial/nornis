import { flushPromises } from '@vue/test-utils'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { defineComponent, h, nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DOCUMENT_SELECTABLE_TYPES,
  DOCUMENT_TYPE_PRESETS,
  DocumentPropertiesDialog,
  MAX_DOCUMENT_IMAGE_BYTES,
  allowedChildTypes,
  allowedTargetTypes,
  buildDocumentTree,
  collectDocumentSubtreeIds,
  createDocument,
  createDocumentImageProxy,
  deleteDocument,
  documentPropertiesSchema,
  fetchDocumentImage,
  findDocumentAncestorIds,
  getDocument,
  getDocumentDisplayTitle,
  getDocumentIcon,
  getDocumentTypePreset,
  getPlotChronologicalDocuments,
  isDatedDocumentType,
  isDocumentImageUrl,
  isSystemDocument,
  isValidDateOnly,
  listDocuments,
  moveDocument,
  updateDocument,
  uploadDocumentImage,
  validateDocumentImageFile,
  type DocumentDetail,
  type DocumentSummary,
  type DocumentSystemKey,
  type DocumentType
} from '~~/entities/document'
import type { ProjectDetail } from '~~/entities/project'
import { DocumentPage } from '~~/pages/document'
import { createApiClient, type ApiClient } from '~~/shared/api'
import { clearSession, setSession } from '~~/shared/session'
import { DocumentTree } from '~~/widgets/project-shell'

const { navigateToMock } = vi.hoisted(() => ({ navigateToMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateToMock)

const ownerProject: ProjectDetail = {
  id: 10,
  slug: 'moy-proekt',
  title: 'Мой проект',
  description: 'Описание проекта',
  visibility: 'PUBLIC',
  owner: { id: 1, nickname: 'user', avatarUrl: null },
  members: [{ userId: 2, nickname: 'anna', avatarUrl: null, permission: 'EDIT' }],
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
  startDate: string | null = null,
  endDate: string | null = null
): DocumentSummary {
  return {
    id,
    projectId: 10,
    parentId,
    position,
    type,
    systemKey,
    icon: null,
    title,
    startDate,
    endDate,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  }
}

const documentSummary = makeSummary(5, null, 1, 'Заметка', 'NOTE')
const documentDetail: DocumentDetail = {
  ...documentSummary,
  content: '# Исходный текст'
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

function signIn(): void {
  setSession({
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    user: { id: 1, email: 'user@gmail.com', nickname: 'user', role: 'USER', avatarUrl: null }
  })
}

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 25))
  await flushPromises()
  await nextTick()
}

function setNativeValue(element: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(element, value)
  element.dispatchEvent(new Event('input', { bubbles: true }))
}

function createDataTransfer(): {
  effectAllowed: string
  dropEffect: string
  setData: (format: string, value: string) => void
  getData: (format: string) => string
} {
  const data = new Map<string, string>()
  return {
    effectAllowed: '',
    dropEffect: '',
    setData: (format, value) => {
      data.set(format, value)
    },
    getData: (format) => data.get(format) ?? ''
  }
}

function dispatchDrag(
  target: Element,
  type: string,
  options: {
    clientY?: number
    dataTransfer?: ReturnType<typeof createDataTransfer>
  } = {}
): Event {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'clientY', { value: options.clientY ?? 0 })
  Object.defineProperty(event, 'dataTransfer', {
    value: options.dataTransfer ?? createDataTransfer()
  })
  target.dispatchEvent(event)
  return event
}

function setRowHeight(element: Element, height = 32): void {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 200,
    bottom: height,
    width: 200,
    height,
    toJSON: () => ({})
  } as DOMRect)
}

function cleanupOverlays(): void {
  for (const selector of [
    '[data-slot="dialog-content"]',
    '[data-slot="dropdown-menu-content"]',
    '[data-slot="select-content"]',
    '[role="dialog"]'
  ]) {
    document.querySelectorAll(selector).forEach((element) => element.remove())
  }
}

const EditorStub = defineComponent({
  name: 'DocumentEditor',
  props: {
    modelValue: { type: String, required: true },
    readonly: { type: Boolean, required: true },
    theme: { type: String, required: true },
    editorLabel: { type: String, required: true },
    uploadImage: { type: Function, required: true },
    resolveImageUrl: { type: Function, required: true }
  },
  emits: ['update:modelValue'],
  setup(_props, { slots }) {
    return () => h('div', { 'data-testid': 'editor' }, slots.default?.())
  }
})

describe('document domain', () => {
  it('validates document properties and image files', () => {
    const t = (key: string) => key
    const schema = documentPropertiesSchema(t)
    expect(schema.safeParse({ title: ' Татуин ', type: 'PLANET', icon: '🪐' }).success).toBe(true)
    expect(schema.safeParse({ title: '   ', type: 'NOTE', icon: '' }).success).toBe(false)
    expect(schema.safeParse({ title: 'x'.repeat(201), type: 'NOTE', icon: '' }).success).toBe(false)
    expect(
      schema.safeParse({ title: 'Документ', type: 'NOTE', icon: 'x'.repeat(33) }).success
    ).toBe(false)
    expect(schema.safeParse({ title: 'Документ', type: 'OTHER', icon: '' }).success).toBe(false)
    expect(
      schema.safeParse({ title: 'Событие', type: 'STORY', icon: '', startDate: '', endDate: '' })
        .success
    ).toBe(false)
    expect(
      schema.safeParse({
        title: 'Событие',
        type: 'EVENT',
        icon: '',
        startDate: '2026-01-10',
        endDate: '2026-01-20'
      }).success
    ).toBe(true)
    expect(
      schema.safeParse({
        title: 'Событие',
        type: 'EVENT',
        icon: '',
        startDate: '2026-01-10',
        endDate: '2026-01-09'
      }).success
    ).toBe(false)
    expect(
      schema.safeParse({
        title: 'Событие',
        type: 'EVENT',
        icon: '',
        startDate: '2026-02-30',
        endDate: '2026-03-01'
      }).success
    ).toBe(false)
    expect(isValidDateOnly('2024-02-29')).toBe(true)
    expect(isValidDateOnly('2025-02-29')).toBe(false)
    expect(isDatedDocumentType('STORY')).toBe(true)
    expect(isDatedDocumentType('NOTE')).toBe(false)

    expect(validateDocumentImageFile(new File(['x'], 'a.png', { type: 'image/png' }))).toBeNull()
    expect(validateDocumentImageFile(new File(['x'], 'a.jpg', { type: 'image/jpeg' }))).toBeNull()
    expect(validateDocumentImageFile(new File(['x'], 'a.webp', { type: 'image/webp' }))).toBeNull()
    expect(validateDocumentImageFile(new File(['x'], 'a.gif', { type: 'image/gif' }))).toBeNull()
    expect(
      validateDocumentImageFile(new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' }))
    ).toBe('invalid_type')
    expect(validateDocumentImageFile(new File(['x'], 'a.png', { type: 'image/png' }))).toBeNull()
    expect(validateDocumentImageFile(new File([], 'empty.png', { type: 'image/png' }))).toBe(
      'invalid_type'
    )
    expect(validateDocumentImageFile(new File(['x'], 'a.txt', { type: 'text/plain' }))).toBe(
      'invalid_type'
    )
    const oversized = new File([new Uint8Array(MAX_DOCUMENT_IMAGE_BYTES + 1)], 'big.png', {
      type: 'image/png'
    })
    expect(validateDocumentImageFile(oversized)).toBe('too_large')
    const boundary = new File([new Uint8Array(MAX_DOCUMENT_IMAGE_BYTES)], 'limit.png', {
      type: 'image/png'
    })
    expect(validateDocumentImageFile(boundary)).toBeNull()

    expect(isDocumentImageUrl('/api/document-images/12')).toBe(true)
    expect(isDocumentImageUrl('/api/document-images/12?v=1')).toBe(true)
    expect(isDocumentImageUrl('https://example.com/image.png')).toBe(false)
    expect(isDocumentImageUrl('/api/document-images/abc')).toBe(false)
  })

  it('provides type presets and default icons with overrides', () => {
    const t = (key: string) => key
    expect(DOCUMENT_TYPE_PRESETS).toHaveLength(10)
    expect(DOCUMENT_SELECTABLE_TYPES).toHaveLength(10)
    expect(new Set(DOCUMENT_TYPE_PRESETS.map((preset) => preset.defaultIcon)).size).toBe(10)
    expect(DOCUMENT_TYPE_PRESETS.map((preset) => preset.type)).not.toContain('SECTION')
    expect(DOCUMENT_TYPE_PRESETS.map((preset) => preset.type)).not.toContain('RULE')
    expect(getDocumentTypePreset('PLANET').defaultIcon).toBe('🪐')
    expect(getDocumentTypePreset('SECTION').defaultIcon).toBe('📁')
    expect(getDocumentIcon({ type: 'PLANET', icon: null })).toBe('🪐')
    expect(getDocumentIcon({ type: 'PLANET', icon: '  ' })).toBe('🪐')
    expect(getDocumentIcon({ type: 'PLANET', icon: '⭐' })).toBe('⭐')
    const system = makeSummary(8, null, 0, 'Описание проекта', 'SECTION', 'PROJECT_DESCRIPTION')
    expect(isSystemDocument(system)).toBe(true)
    expect(isSystemDocument(makeSummary(9, 8, 0, 'Татуин', 'PLANET'))).toBe(false)
    expect(getDocumentDisplayTitle(system, t)).toBe('documents.systemSections.PROJECT_DESCRIPTION')
    expect(getDocumentDisplayTitle(makeSummary(9, 8, 0, 'Татуин', 'PLANET'), t)).toBe('Татуин')
  })

  it('builds ordered trees, subtree ids and ancestor paths', () => {
    const documents = [
      makeSummary(4, null, 2, 'Сюжет'),
      makeSummary(3, 1, 2, 'Энакин'),
      makeSummary(2, 1, 1, 'Окружение'),
      makeSummary(1, null, 1, 'Описание проекта'),
      makeSummary(5, 99, 1, 'Потерянный родитель')
    ]

    const tree = buildDocumentTree(documents)
    expect(tree.map((node) => node.document.id)).toEqual([1, 5, 4])
    expect(tree[0]!.children.map((node) => node.document.id)).toEqual([2, 3])
    expect(tree[1]!.document.id).toBe(5)
    expect(collectDocumentSubtreeIds(documents, 1).sort()).toEqual([1, 2, 3])
    expect(findDocumentAncestorIds(documents, 3)).toEqual([1])
    expect(findDocumentAncestorIds(documents, 1)).toEqual([])
  })

  it('orders Plot documents chronologically and computes allowed child and target types', () => {
    const documents = [
      makeSummary(1, null, 2, 'Сюжет', 'SECTION', 'PLOT'),
      makeSummary(10, 1, 0, 'Поздняя история', 'STORY', null, '2026-03-01', '2026-03-10'),
      makeSummary(11, 1, 1, 'Ранняя история', 'STORY', null, '2026-01-01', '2026-01-10'),
      makeSummary(12, 1, 2, 'Заметка', 'NOTE'),
      makeSummary(13, 11, 0, 'Среднее событие', 'EVENT', null, '2026-02-01', '2026-02-05'),
      makeSummary(14, 11, 1, 'Внутренняя заметка', 'NOTE'),
      makeSummary(2, null, 1, 'Окружение', 'SECTION', 'ENVIRONMENT'),
      makeSummary(20, 2, 0, 'Таймлайн', 'TIMELINE')
    ]

    const tree = buildDocumentTree(documents)
    const plot = tree.find((node) => node.document.id === 1)!
    expect(plot.children.map((node) => node.document.id)).toEqual([11, 10, 12])
    expect(plot.children[0]!.children.map((node) => node.document.id)).toEqual([13, 14])
    expect(getPlotChronologicalDocuments(documents).map((document) => document.id)).toEqual([
      11, 13, 10
    ])

    expect(allowedChildTypes(documents[0]!)).toEqual(['STORY', 'EVENT', 'NOTE'])
    expect(allowedChildTypes(makeSummary(30, 1, 0, 'Заметка', 'NOTE'))).toEqual([])
    expect(allowedChildTypes(makeSummary(31, 2, 0, 'Таймлайн', 'TIMELINE'))).toEqual([
      'PLANET',
      'LOCATION',
      'RACE',
      'FACTION',
      'CHARACTER',
      'ITEM',
      'NOTE'
    ])
    expect(
      allowedChildTypes(
        makeSummary(32, null, 0, 'Описание проекта', 'SECTION', 'PROJECT_DESCRIPTION')
      )
    ).toEqual(['NOTE'])
    expect(allowedChildTypes(makeSummary(33, 2, 0, 'Окружение', 'SECTION', 'ENVIRONMENT'))).toEqual(
      ['TIMELINE', 'NOTE']
    )
    expect(allowedTargetTypes(documents[2]!, documents)).toEqual(['STORY'])
  })

  it('loads authenticated document images through a cached blob proxy', async () => {
    const OriginalURL = globalThis.URL
    const objectUrls = new Map<string, string>()
    const revoked: string[] = []
    let nextObjectUrl = 0
    const URLStub = class extends OriginalURL {
      static override createObjectURL = () => {
        nextObjectUrl += 1
        const url = `blob:image-${nextObjectUrl}`
        objectUrls.set(url, url)
        return url
      }
      static override revokeObjectURL = (url: string) => {
        revoked.push(url)
      }
    }
    vi.stubGlobal('URL', URLStub)

    const requestBlob = vi.fn(async () => new Blob(['image'], { type: 'image/png' }))
    const api = { request: vi.fn(), requestBlob } as unknown as ApiClient
    const proxy = createDocumentImageProxy(api)

    expect(proxy.resolve('https://example.com/a.png')).toBe('https://example.com/a.png')
    const pending = proxy.resolve('/api/document-images/9')
    expect(pending).toBeInstanceOf(Promise)
    await expect(pending).resolves.toBe('blob:image-1')
    expect(requestBlob).toHaveBeenCalledTimes(1)
    expect(requestBlob).toHaveBeenCalledWith('/document-images/9')
    await expect(Promise.resolve(proxy.resolve('/api/document-images/9'))).resolves.toBe(
      'blob:image-1'
    )
    expect(requestBlob).toHaveBeenCalledTimes(1)

    proxy.dispose()
    expect(revoked).toEqual(['blob:image-1'])
    expect(proxy.resolve('/api/document-images/9')).toBe('/api/document-images/9')
  })

  it('sends document CRUD and multipart image requests', async () => {
    signIn()
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith('/projects/moy-proekt/documents')) {
        return jsonResponse([documentSummary])
      }
      if (method === 'GET' && url.endsWith('/projects/moy-proekt/documents/5')) {
        return jsonResponse(documentDetail)
      }
      if (method === 'POST' && url.endsWith('/projects/moy-proekt/documents')) {
        return jsonResponse(documentDetail, 201)
      }
      if (method === 'PATCH' && url.endsWith('/projects/moy-proekt/documents/5/move')) {
        return jsonResponse([documentSummary])
      }
      if (method === 'PATCH' && url.endsWith('/projects/moy-proekt/documents/5')) {
        return jsonResponse(documentDetail)
      }
      if (method === 'DELETE' && url.endsWith('/projects/moy-proekt/documents/5')) {
        return new Response(null, { status: 204 })
      }
      if (method === 'POST' && url.endsWith('/projects/moy-proekt/document-images')) {
        return jsonResponse({
          id: 9,
          url: '/api/document-images/9',
          mimeType: 'image/png',
          size: 5,
          createdAt: '2026-01-01T00:00:00.000Z'
        })
      }
      if (method === 'GET' && url.endsWith('/document-images/9')) {
        return new Response(new Blob(['image'], { type: 'image/png' }), {
          status: 200,
          headers: { 'Content-Type': 'image/png' }
        })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    const api = createApiClient({ baseUrl: 'http://api.test/api', fetchFn: fetchMock })

    await listDocuments(api, 'moy-proekt')
    await getDocument(api, 'moy-proekt', 5)
    await createDocument(api, 'moy-proekt', {
      title: 'Заметка',
      type: 'NOTE',
      parentId: 1
    })
    await updateDocument(api, 'moy-proekt', 5, { content: '# Текст' })
    await moveDocument(api, 'moy-proekt', 5, { parentId: 1, position: 0 })
    await deleteDocument(api, 'moy-proekt', 5)
    const image = await uploadDocumentImage(
      api,
      'moy-proekt',
      5,
      new File(['image'], 'image.png', { type: 'image/png' })
    )
    expect(image.url).toBe('/api/document-images/9')
    const blob = await fetchDocumentImage(api, '/api/document-images/9')
    expect(blob.type).toBe('image/png')

    expect(fetchMock).toHaveBeenCalledTimes(8)
    const createCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith('/projects/moy-proekt/documents') && init?.method === 'POST'
    ) as [string, RequestInit]
    expect(JSON.parse(String(createCall[1].body))).toEqual({
      title: 'Заметка',
      type: 'NOTE',
      parentId: 1
    })
    const moveCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith('/projects/moy-proekt/documents/5/move') && init?.method === 'PATCH'
    ) as [string, RequestInit]
    expect(JSON.parse(String(moveCall[1].body))).toEqual({
      parentId: 1,
      position: 0
    })
    const uploadCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith('/projects/moy-proekt/document-images') && init?.method === 'POST'
    ) as [string, RequestInit]
    expect(new Headers(uploadCall[1].headers).has('Content-Type')).toBe(false)
    const form = uploadCall[1].body as FormData
    expect(form.get('documentId')).toBe('5')
    expect(form.get('file')).toBeInstanceOf(File)
    expect(fetchMock.mock.calls[0]![0]).toBe('http://api.test/api/projects/moy-proekt/documents')
  })
})

describe('document page', () => {
  beforeEach(() => {
    localStorage.clear()
    clearSession()
    navigateToMock.mockReset()
    const OriginalURL = globalThis.URL
    vi.stubGlobal(
      'URL',
      class extends OriginalURL {
        static override createObjectURL = () => 'blob:document-image'
        static override revokeObjectURL = () => {}
      }
    )
  })

  afterEach(() => {
    cleanupOverlays()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    clearSession()
    localStorage.clear()
  })

  function createDocumentPageFetch(
    project: ProjectDetail = ownerProject,
    options: {
      imageUploadError?: { status: number; code: string; message: string }
    } = {}
  ) {
    const patchRequests: Array<{ url: string; body: unknown }> = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith('/projects/moy-proekt')) {
        return jsonResponse(project)
      }
      if (method === 'GET' && url.endsWith('/projects/moy-proekt/documents')) {
        return jsonResponse([documentSummary])
      }
      if (method === 'GET' && url.endsWith('/projects/moy-proekt/documents/5')) {
        return jsonResponse(documentDetail)
      }
      if (method === 'PATCH' && url.endsWith('/projects/moy-proekt/documents/5')) {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>
        patchRequests.push({ url, body })
        return jsonResponse({ ...documentDetail, ...body })
      }
      if (method === 'POST' && url.endsWith('/projects/moy-proekt/document-images')) {
        if (options.imageUploadError) {
          const { status, code, message } = options.imageUploadError
          return apiError(status, code, message)
        }
        return jsonResponse(
          {
            id: 9,
            url: '/api/document-images/9',
            mimeType: 'image/png',
            size: 5,
            createdAt: '2026-01-01T00:00:00.000Z'
          },
          201
        )
      }
      if (method === 'GET' && url.endsWith('/document-images/9')) {
        return new Response(new Blob(['image'], { type: 'image/png' }), {
          status: 200,
          headers: { 'Content-Type': 'image/png' }
        })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)
    return { fetchMock, patchRequests }
  }

  it('autosaves content after the debounce and shows save status', async () => {
    signIn()
    const { fetchMock, patchRequests } = createDocumentPageFetch()

    const wrapper = await mountSuspended(DocumentPage, {
      route: '/app/project/moy-proekt/docs/5',
      global: { stubs: { DocumentEditor: EditorStub } }
    })
    await settle()

    expect(wrapper.text()).toContain('Заметка')
    expect(wrapper.text()).toContain('Сохранено')
    const editor = wrapper.findComponent(EditorStub)
    expect(editor.exists()).toBe(true)
    expect(editor.props('readonly')).toBe(false)
    expect(editor.props('modelValue')).toBe('# Исходный текст')

    vi.useFakeTimers()
    editor.vm.$emit('update:modelValue', '# Новый текст')
    await nextTick()
    expect(wrapper.text()).toContain('Сохранение…')
    expect(patchRequests).toHaveLength(0)

    vi.advanceTimersByTime(999)
    await flushPromises()
    expect(patchRequests).toHaveLength(0)

    vi.advanceTimersByTime(1)
    await flushPromises()
    expect(patchRequests).toEqual([
      {
        url: 'http://localhost:3001/api/projects/moy-proekt/documents/5',
        body: { content: '# Новый текст' }
      }
    ])
    expect(wrapper.text()).toContain('Сохранено')
    expect(fetchMock).toHaveBeenCalled()

    wrapper.unmount()
  })

  it('saves immediately with Cmd/Ctrl+S and retries after an error', async () => {
    signIn()
    const { fetchMock, patchRequests } = createDocumentPageFetch()
    let failNextPatch = true
    const baseFetch = fetchMock.getMockImplementation()!
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (
        failNextPatch &&
        init?.method === 'PATCH' &&
        url.endsWith('/projects/moy-proekt/documents/5')
      ) {
        failNextPatch = false
        return apiError(500, 'internal_error')
      }
      return baseFetch(input, init)
    })

    const wrapper = await mountSuspended(DocumentPage, {
      route: '/app/project/moy-proekt/docs/5',
      global: { stubs: { DocumentEditor: EditorStub } }
    })
    await settle()
    const editor = wrapper.findComponent(EditorStub)

    editor.vm.$emit('update:modelValue', '# Срочно')
    await nextTick()
    const event = new KeyboardEvent('keydown', {
      key: 's',
      metaKey: true,
      bubbles: true,
      cancelable: true
    })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    await settle()
    expect(wrapper.text()).toContain('Ошибка сохранения')
    expect(patchRequests).toHaveLength(0)

    const retry = wrapper.findAll('button').find((button) => button.text().includes('Повторить'))
    expect(retry).toBeDefined()
    await retry!.trigger('click')
    await settle()
    expect(patchRequests).toEqual([
      {
        url: 'http://localhost:3001/api/projects/moy-proekt/documents/5',
        body: { content: '# Срочно' }
      }
    ])
    expect(wrapper.text()).toContain('Сохранено')

    const secondEvent = new KeyboardEvent('keydown', {
      key: 's',
      ctrlKey: true,
      bubbles: true,
      cancelable: true
    })
    window.dispatchEvent(secondEvent)
    await settle()
    expect(patchRequests).toHaveLength(1)

    wrapper.unmount()
  })

  it('opens documents as read-only for project members with READ access', async () => {
    signIn()
    const { fetchMock, patchRequests } = createDocumentPageFetch({
      ...ownerProject,
      isOwner: false,
      myPermission: 'READ'
    })

    const wrapper = await mountSuspended(DocumentPage, {
      route: '/app/project/moy-proekt/docs/5',
      global: { stubs: { DocumentEditor: EditorStub } }
    })
    await settle()

    expect(wrapper.text()).toContain('Только чтение')
    expect(wrapper.text()).not.toContain('Сохранить')
    expect(wrapper.find('button[aria-label="Свойства документа"]').exists()).toBe(false)
    const editor = wrapper.findComponent(EditorStub)
    expect(editor.props('readonly')).toBe(true)

    vi.useFakeTimers()
    editor.vm.$emit('update:modelValue', '# Нельзя менять')
    await nextTick()
    vi.advanceTimersByTime(1500)
    await flushPromises()
    const keydown = new KeyboardEvent('keydown', {
      key: 's',
      metaKey: true,
      bubbles: true,
      cancelable: true
    })
    window.dispatchEvent(keydown)
    expect(keydown.defaultPrevented).toBe(false)
    expect(patchRequests).toHaveLength(0)
    expect(wrapper.text()).not.toContain('Сохранение…')
    expect(fetchMock).toHaveBeenCalled()

    wrapper.unmount()
  })

  it('shows a not-found state when the document is missing', async () => {
    signIn()
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/projects/moy-proekt')) {
        return jsonResponse(ownerProject)
      }
      if (url.endsWith('/projects/moy-proekt/documents')) {
        return jsonResponse([])
      }
      if (url.endsWith('/projects/moy-proekt/documents/404')) {
        return apiError(404, 'document_not_found')
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(DocumentPage, {
      route: '/app/project/moy-proekt/docs/404',
      global: { stubs: { DocumentEditor: EditorStub } }
    })
    await settle()

    expect(wrapper.text()).toContain('Документ не найден')
    expect(wrapper.find('a[href="/app/project/moy-proekt"]').exists()).toBe(true)
    expect(wrapper.findComponent(EditorStub).exists()).toBe(false)

    wrapper.unmount()
  })

  it('reuses the same page key when switching between documents in a project', async () => {
    signIn()
    createDocumentPageFetch()
    const wrapper = await mountSuspended(DocumentPage, {
      route: '/app/project/moy-proekt/docs/5',
      global: { stubs: { DocumentEditor: EditorStub } }
    })
    await settle()

    const nuxtApp = useNuxtApp()
    const current = nuxtApp.$router.currentRoute.value
    const key = current.matched.at(-1)?.meta.key
    expect(typeof key).toBe('function')
    if (typeof key === 'function') {
      const keyFor = (documentId: string) =>
        key({
          ...current,
          params: { ...current.params, documentId }
        })
      expect(keyFor('5')).toBe(keyFor('6'))
    }

    wrapper.unmount()
  })

  it('localizes built-in sections and keeps their content editable without properties', async () => {
    signIn()
    const systemSummary = makeSummary(
      5,
      null,
      0,
      'Описание проекта',
      'SECTION',
      'PROJECT_DESCRIPTION'
    )
    const systemDetail: DocumentDetail = { ...systemSummary, content: 'Описание мира' }
    const patchRequests: Array<{ url: string; body: unknown }> = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith('/projects/moy-proekt')) {
        return jsonResponse(ownerProject)
      }
      if (method === 'GET' && url.endsWith('/projects/moy-proekt/documents')) {
        return jsonResponse([systemSummary])
      }
      if (method === 'GET' && url.endsWith('/projects/moy-proekt/documents/5')) {
        return jsonResponse(systemDetail)
      }
      if (method === 'PATCH' && url.endsWith('/projects/moy-proekt/documents/5')) {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>
        patchRequests.push({ url, body })
        return jsonResponse({ ...systemDetail, ...body })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(DocumentPage, {
      route: '/app/project/moy-proekt/docs/5',
      global: { stubs: { DocumentEditor: EditorStub } }
    })
    await settle()

    expect(wrapper.text()).toContain('Описание проекта')
    expect(wrapper.find('button[aria-label="Свойства документа"]').exists()).toBe(false)
    const editor = wrapper.findComponent(EditorStub)
    expect(editor.props('readonly')).toBe(false)
    expect(editor.props('editorLabel')).toBe('Описание проекта')

    vi.useFakeTimers()
    editor.vm.$emit('update:modelValue', 'Новое описание')
    await nextTick()
    vi.advanceTimersByTime(1000)
    await flushPromises()
    expect(patchRequests).toEqual([
      {
        url: 'http://localhost:3001/api/projects/moy-proekt/documents/5',
        body: { content: 'Новое описание' }
      }
    ])

    wrapper.unmount()
  })

  it('updates document properties and uploads images with validation', async () => {
    signIn()
    const { fetchMock, patchRequests } = createDocumentPageFetch()
    const wrapper = await mountSuspended(DocumentPage, {
      route: '/app/project/moy-proekt/docs/5',
      global: { stubs: { DocumentEditor: EditorStub } }
    })
    await settle()

    await wrapper.get('button[aria-label="Свойства документа"]').trigger('click')
    await nextTick()
    await flushPromises()
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')
    expect(dialog).not.toBeNull()
    const titleInput = dialog!.querySelector<HTMLInputElement>('input')!
    expect(dialog!.querySelector('input[type="date"]')).toBeNull()
    setNativeValue(titleInput, 'Новое имя')
    dialog!
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()

    expect(patchRequests).toEqual([
      {
        url: 'http://localhost:3001/api/projects/moy-proekt/documents/5',
        body: { title: 'Новое имя', type: 'NOTE', icon: null }
      }
    ])
    expect(wrapper.text()).toContain('Новое имя')

    const editor = wrapper.findComponent(EditorStub)
    const uploadImage = editor.props('uploadImage') as (file: File) => Promise<string>
    const svg = new File(['<svg/>'], 'image.svg', { type: 'image/svg+xml' })
    await expect(uploadImage(svg)).rejects.toThrow('Нужен файл PNG, JPEG, WebP или GIF.')
    await settle()
    expect(wrapper.text()).toContain('Нужен файл PNG, JPEG, WebP или GIF.')
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0)

    const png = new File(['image'], 'image.png', { type: 'image/png' })
    await expect(uploadImage(png)).resolves.toBe('/api/document-images/9')
    const uploadCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url).endsWith('/projects/moy-proekt/document-images') && init?.method === 'POST'
    ) as [string, RequestInit]
    const form = uploadCall[1].body as FormData
    expect(form.get('documentId')).toBe('5')
    expect((form.get('file') as File).name).toBe('image.png')

    const resolveImageUrl = editor.props('resolveImageUrl') as (
      url: string
    ) => string | Promise<string>
    expect(resolveImageUrl('https://example.com/a.png')).toBe('https://example.com/a.png')
    await expect(resolveImageUrl('/api/document-images/9')).resolves.toBe('blob:document-image')
    const imageCall = fetchMock.mock.calls.find(([url]) =>
      String(url).endsWith('/document-images/9')
    ) as [string, RequestInit]
    expect(imageCall).toBeDefined()
    expect(new Headers(imageCall[1].headers).get('Authorization')).toBe('Bearer access-1')

    wrapper.unmount()
  })

  it('shows date fields for STORY and EVENT properties and submits the date range', async () => {
    signIn()
    const slug = 'story-props-proekt'
    const project: ProjectDetail = { ...ownerProject, slug }
    const plot = makeSummary(1, null, 2, 'Сюжет', 'SECTION', 'PLOT')
    const story = makeSummary(5, 1, 0, 'История', 'STORY', null, '2026-01-10', '2026-01-20')
    const detail: DocumentDetail = { ...story, content: '# История' }
    const patchRequests: Array<{ url: string; body: unknown }> = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith(`/projects/${slug}`)) {
        return jsonResponse(project)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/documents`)) {
        return jsonResponse([plot, story])
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/documents/5`)) {
        return jsonResponse(detail)
      }
      if (method === 'PATCH' && url.endsWith(`/projects/${slug}/documents/5`)) {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>
        patchRequests.push({ url, body })
        return jsonResponse({ ...detail, ...body })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(DocumentPage, {
      route: `/app/project/${slug}/docs/5`,
      global: { stubs: { DocumentEditor: EditorStub } }
    })
    await settle()

    expect(wrapper.text()).toContain('2026-01-10 — 2026-01-20')
    await wrapper.get('button[aria-label="Свойства документа"]').trigger('click')
    await nextTick()
    await flushPromises()
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')!
    const dateInputs = Array.from(dialog.querySelectorAll<HTMLInputElement>('input[type="date"]'))
    expect(dateInputs).toHaveLength(2)
    expect(dateInputs.map((input) => input.value)).toEqual(['2026-01-10', '2026-01-20'])

    setNativeValue(dateInputs[0]!, '2026-01-15')
    setNativeValue(dateInputs[1]!, '2026-01-25')
    await nextTick()
    dialog
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()

    expect(patchRequests).toEqual([
      {
        url: `http://localhost:3001/api/projects/${slug}/documents/5`,
        body: {
          title: 'История',
          type: 'STORY',
          icon: null,
          startDate: '2026-01-15',
          endDate: '2026-01-25'
        }
      }
    ])
    expect(wrapper.text()).toContain('2026-01-15 — 2026-01-25')

    wrapper.unmount()
  })

  it('shows chronological previous and next links for Plot stories and events', async () => {
    signIn()
    const slug = 'plot-nav-proekt'
    const project: ProjectDetail = { ...ownerProject, slug }
    const documents = [
      makeSummary(1, null, 0, 'Описание проекта', 'SECTION', 'PROJECT_DESCRIPTION'),
      makeSummary(2, null, 1, 'Окружение', 'SECTION', 'ENVIRONMENT'),
      makeSummary(3, null, 2, 'Сюжет', 'SECTION', 'PLOT'),
      makeSummary(10, 3, 0, 'Поздняя история', 'STORY', null, '2026-03-01', '2026-03-05'),
      makeSummary(11, 3, 1, 'Ранняя история', 'STORY', null, '2026-01-01', '2026-01-02'),
      makeSummary(12, 11, 0, 'Среднее событие', 'EVENT', null, '2026-02-01', '2026-02-02'),
      makeSummary(13, 3, 2, 'Заметка', 'NOTE')
    ]
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith(`/projects/${slug}`)) {
        return jsonResponse(project)
      }
      if (method === 'GET' && url.endsWith(`/projects/${slug}/documents`)) {
        return jsonResponse(documents)
      }
      const detailMatch = new RegExp(`/projects/${slug}/documents/(\\d+)$`).exec(url)
      if (method === 'GET' && detailMatch) {
        const found = documents.find((entry) => entry.id === Number(detailMatch[1]))
        return found
          ? jsonResponse({ ...found, content: `# ${found.title}` })
          : apiError(404, 'document_not_found')
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const firstWrapper = await mountSuspended(DocumentPage, {
      route: `/app/project/${slug}/docs/11`,
      global: { stubs: { DocumentEditor: EditorStub } }
    })
    await settle()

    const firstNav = firstWrapper.get(`nav[aria-label="Навигация по сюжету"]`)
    expect(firstNav.find('button[aria-label="Предыдущий"]').attributes('disabled')).toBeDefined()
    expect(firstNav.find('a[aria-label="Следующий"]').attributes('href')).toBe(
      `/app/project/${slug}/docs/12`
    )
    expect(firstNav.text()).not.toContain('Заметка')
    firstWrapper.unmount()
    cleanupOverlays()

    const lastWrapper = await mountSuspended(DocumentPage, {
      route: `/app/project/${slug}/docs/10`,
      global: { stubs: { DocumentEditor: EditorStub } }
    })
    await settle()

    const lastNav = lastWrapper.get(`nav[aria-label="Навигация по сюжету"]`)
    expect(lastNav.find('a[aria-label="Предыдущий"]').attributes('href')).toBe(
      `/app/project/${slug}/docs/12`
    )
    expect(lastNav.find('button[aria-label="Следующий"]').attributes('disabled')).toBeDefined()
    lastWrapper.unmount()
  })

  it('flushes pending edits when the document page unmounts', async () => {
    signIn()
    const { patchRequests } = createDocumentPageFetch()
    const wrapper = await mountSuspended(DocumentPage, {
      route: '/app/project/moy-proekt/docs/5',
      global: { stubs: { DocumentEditor: EditorStub } }
    })
    await settle()
    const editor = wrapper.findComponent(EditorStub)
    editor.vm.$emit('update:modelValue', '# Перед уходом')
    await nextTick()
    expect(patchRequests).toHaveLength(0)

    wrapper.unmount()
    await settle()
    expect(patchRequests).toEqual([
      {
        url: 'http://localhost:3001/api/projects/moy-proekt/documents/5',
        body: { content: '# Перед уходом' }
      }
    ])
  })

  it('maps upload API failures to localized image errors', async () => {
    signIn()
    createDocumentPageFetch(ownerProject, {
      imageUploadError: { status: 400, code: 'invalid_document_image_type', message: 'bad type' }
    })
    const wrapper = await mountSuspended(DocumentPage, {
      route: '/app/project/moy-proekt/docs/5',
      global: { stubs: { DocumentEditor: EditorStub } }
    })
    await settle()

    const editor = wrapper.findComponent(EditorStub)
    const uploadImage = editor.props('uploadImage') as (file: File) => Promise<string>
    await expect(
      uploadImage(new File(['image'], 'image.png', { type: 'image/png' }))
    ).rejects.toThrow('Нужен файл PNG, JPEG, WebP или GIF.')
    await settle()
    expect(wrapper.text()).toContain('Нужен файл PNG, JPEG, WebP или GIF.')

    wrapper.unmount()
  })

  it('maps multipart payload_too_large to the localized image size error', async () => {
    signIn()
    createDocumentPageFetch(ownerProject, {
      imageUploadError: { status: 413, code: 'payload_too_large', message: 'Payload too large' }
    })
    const wrapper = await mountSuspended(DocumentPage, {
      route: '/app/project/moy-proekt/docs/5',
      global: { stubs: { DocumentEditor: EditorStub } }
    })
    await settle()

    const editor = wrapper.findComponent(EditorStub)
    const uploadImage = editor.props('uploadImage') as (file: File) => Promise<string>
    await expect(
      uploadImage(new File(['image'], 'image.png', { type: 'image/png' }))
    ).rejects.toThrow('Файл больше 5 МБ.')
    await settle()
    expect(wrapper.text()).toContain('Файл больше 5 МБ.')

    wrapper.unmount()
  })
})

describe('project sidebar document tree', () => {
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

  it('renders the tree, expands nodes and highlights the active document', async () => {
    signIn()
    const documents = [
      makeSummary(1, null, 1, 'Описание проекта', 'SECTION', 'PROJECT_DESCRIPTION'),
      makeSummary(2, 1, 1, 'Окружение', 'SECTION', 'ENVIRONMENT'),
      makeSummary(3, 1, 2, 'Энакин', 'CHARACTER'),
      makeSummary(4, null, 2, 'Сюжет', 'SECTION', 'PLOT')
    ]
    const fetchMock = vi.fn(async () => jsonResponse(documents))
    vi.stubGlobal('fetch', fetchMock)

    const treeProject: ProjectDetail = { ...ownerProject, slug: 'tree-proekt-1' }
    const wrapper = await mountSuspended(DocumentTree, {
      props: { project: treeProject },
      route: '/app/project/tree-proekt-1/docs/3'
    })
    await settle()

    expect(wrapper.text()).toContain('Документы')
    expect(wrapper.text()).toContain('Описание проекта')
    expect(wrapper.text()).toContain('Окружение')
    expect(wrapper.text()).toContain('Энакин')
    expect(wrapper.text()).toContain('Сюжет')
    const active = wrapper.get('a[aria-current="page"]')
    expect(active.text()).toContain('Энакин')
    expect(active.attributes('href')).toBe('/app/project/tree-proekt-1/docs/3')
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:3001/api/projects/tree-proekt-1/documents',
      expect.anything()
    )
    expect(wrapper.text()).not.toContain('📁')
    expect(wrapper.text()).toContain('🧑')
    const descriptionItem = wrapper
      .findAll('li')
      .find((item) => item.find('a').exists() && item.find('a').text() === 'Описание проекта')!
    const descriptionRow = descriptionItem.element.querySelector(':scope > div')!
    const rowChildren = Array.from(descriptionRow.children)
    const descriptionLink = descriptionRow.querySelector('a')!
    const descriptionToggle = descriptionRow.querySelector('button[aria-label="Свернуть"]')!
    expect(rowChildren.indexOf(descriptionLink)).toBeLessThan(
      rowChildren.indexOf(descriptionToggle)
    )

    const rootItem = wrapper
      .findAll('li')
      .find((item) => item.text().includes('Описание проекта') && item.find('ul').exists())
    const collapseButton = rootItem!.find('li > div button[aria-label="Свернуть"]')
    await collapseButton.trigger('click')
    await nextTick()
    expect(wrapper.text()).not.toContain('Энакин')

    const expandButton = wrapper.find('li > div button[aria-label="Развернуть"]')
    await expandButton.trigger('click')
    await nextTick()
    expect(wrapper.text()).toContain('Энакин')

    wrapper.unmount()
  })

  it('hides editing controls for members with READ access and shows them for editors', async () => {
    signIn()
    const documents = [
      makeSummary(1, null, 0, 'Описание проекта', 'SECTION', 'PROJECT_DESCRIPTION'),
      makeSummary(2, 1, 0, 'Заметка')
    ]
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(documents))
    )

    const readonlyProject: ProjectDetail = {
      ...ownerProject,
      slug: 'tree-proekt-2',
      isOwner: false,
      myPermission: 'READ'
    }
    const readonlyWrapper = await mountSuspended(DocumentTree, {
      props: { project: readonlyProject },
      route: '/app/project/tree-proekt-2'
    })
    await settle()
    expect(readonlyWrapper.text()).toContain('Описание проекта')
    expect(readonlyWrapper.get('li[data-document-id="1"] > div').attributes('draggable')).not.toBe(
      'true'
    )
    await readonlyWrapper.get('button[aria-label="Развернуть"]').trigger('click')
    await nextTick()
    expect(readonlyWrapper.text()).toContain('Заметка')
    expect(readonlyWrapper.get('li[data-document-id="2"] > div').attributes('draggable')).not.toBe(
      'true'
    )
    expect(readonlyWrapper.find('button[aria-label^="Действия с документом"]').exists()).toBe(false)
    readonlyWrapper.unmount()

    const editorWrapper = await mountSuspended(DocumentTree, {
      props: {
        project: { ...ownerProject, slug: 'tree-proekt-2', isOwner: false, myPermission: 'EDIT' }
      },
      route: '/app/project/tree-proekt-2'
    })
    await settle()
    expect(editorWrapper.get('li[data-document-id="1"] > div').attributes('draggable')).not.toBe(
      'true'
    )
    expect(editorWrapper.find('button[aria-label^="Действия с документом"]').exists()).toBe(true)
    editorWrapper.unmount()
  })

  it('allows creating children in built-in sections but protects their metadata', async () => {
    signIn()
    const documents = [
      makeSummary(1, null, 0, 'Описание проекта', 'SECTION', 'PROJECT_DESCRIPTION')
    ]
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(documents))
    )
    const wrapper = await mountSuspended(DocumentTree, {
      props: { project: { ...ownerProject, slug: 'tree-proekt-system' } },
      route: '/app/project/tree-proekt-system/docs/1'
    })
    await settle()

    const trigger = wrapper.get('button[aria-label="Действия с документом"]')
    await trigger.trigger('pointerdown', { button: 0, ctrlKey: false })
    await trigger.trigger('click')
    await nextTick()
    await flushPromises()

    const items = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="dropdown-menu-item"]')
    ).map((item) => item.textContent?.trim() ?? '')
    expect(items).toEqual(['Создать поддокумент'])

    wrapper.unmount()
  })

  it('creates a document under a section through the dialog and navigates to it', async () => {
    signIn()
    const documents = [
      makeSummary(1, null, 0, 'Описание проекта', 'SECTION', 'PROJECT_DESCRIPTION')
    ]
    const created: DocumentDetail = {
      ...makeSummary(11, 1, 0, 'Татуин', 'NOTE'),
      content: ''
    }
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith('/documents')) {
        return jsonResponse(documents)
      }
      if (method === 'POST' && url.endsWith('/documents')) {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>
        expect(body).toEqual({
          title: 'Татуин',
          type: 'NOTE',
          icon: null,
          parentId: 1
        })
        return jsonResponse(created, 201)
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const createProject: ProjectDetail = { ...ownerProject, slug: 'tree-proekt-3' }
    const wrapper = await mountSuspended(DocumentTree, {
      props: { project: createProject },
      route: '/app/project/tree-proekt-3/docs/1'
    })
    await settle()

    expect(wrapper.find('button[aria-label="Создать документ"]').exists()).toBe(false)
    const trigger = wrapper.get('button[aria-label="Действия с документом"]')
    await trigger.trigger('pointerdown', { button: 0, ctrlKey: false })
    await trigger.trigger('click')
    await nextTick()
    await flushPromises()
    const createChildItem = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="dropdown-menu-item"]')
    ).find((item) => item.textContent?.includes('Создать поддокумент'))
    expect(createChildItem).toBeDefined()
    createChildItem!.click()
    await nextTick()
    await flushPromises()
    const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]')
    expect(dialog).not.toBeNull()
    const input = dialog!.querySelector<HTMLInputElement>('input')!
    setNativeValue(input, 'Татуин')
    dialog!
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()

    expect(navigateToMock).toHaveBeenCalledWith('/app/project/tree-proekt-3/docs/11')
    expect(wrapper.text()).toContain('Татуин')
    wrapper.unmount()
  })

  it('passes Plot child types and dates when creating a story', async () => {
    signIn()
    const documents = [makeSummary(1, null, 2, 'Сюжет', 'SECTION', 'PLOT')]
    const created: DocumentDetail = {
      ...makeSummary(11, 1, 0, 'История', 'STORY', null, '2026-01-01', '2026-01-05'),
      content: ''
    }
    let postBody: unknown
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith('/documents')) {
        return jsonResponse(documents)
      }
      if (method === 'POST' && url.endsWith('/documents')) {
        postBody = JSON.parse(String(init?.body))
        return jsonResponse(created, 201)
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(DocumentTree, {
      props: { project: { ...ownerProject, slug: 'tree-proekt-plot' } },
      route: '/app/project/tree-proekt-plot/docs/1'
    })
    await settle()

    const trigger = wrapper.get('button[aria-label="Действия с документом"]')
    await trigger.trigger('pointerdown', { button: 0, ctrlKey: false })
    await trigger.trigger('click')
    await nextTick()
    await flushPromises()
    const createChildItem = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="dropdown-menu-item"]')
    ).find((item) => item.textContent?.includes('Создать поддокумент'))
    createChildItem!.click()
    await nextTick()
    await flushPromises()

    const dialog = wrapper.findComponent(DocumentPropertiesDialog)
    expect(dialog.exists()).toBe(true)
    expect(dialog.props('allowedTypes')).toEqual(['STORY', 'EVENT', 'NOTE'])
    dialog.vm.$emit('submit', {
      title: 'История',
      type: 'STORY',
      icon: '',
      startDate: '2026-01-01',
      endDate: '2026-01-05'
    })
    await settle()

    expect(postBody).toEqual({
      title: 'История',
      type: 'STORY',
      icon: null,
      parentId: 1,
      startDate: '2026-01-01',
      endDate: '2026-01-05'
    })
    expect(navigateToMock).toHaveBeenCalledWith('/app/project/tree-proekt-plot/docs/11')
    wrapper.unmount()
  })

  it('does not offer creating children under a NOTE document', async () => {
    signIn()
    const documents = [
      makeSummary(1, null, 2, 'Сюжет', 'SECTION', 'PLOT'),
      makeSummary(2, 1, 0, 'Заметка', 'NOTE')
    ]
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(documents))
    )
    const wrapper = await mountSuspended(DocumentTree, {
      props: { project: { ...ownerProject, slug: 'tree-proekt-note' } },
      route: '/app/project/tree-proekt-note/docs/2'
    })
    await settle()

    const noteItem = wrapper
      .findAll('li')
      .find((item) => item.find('a').text().includes('Заметка'))!
    const trigger = noteItem.find('button[aria-label="Действия с документом"]')
    await trigger.trigger('pointerdown', { button: 0, ctrlKey: false })
    await trigger.trigger('click')
    await nextTick()
    await flushPromises()

    const items = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="dropdown-menu-item"]')
    ).map((item) => item.textContent?.trim() ?? '')
    expect(items).not.toContain('Создать поддокумент')
    expect(items).toEqual(['Переименовать', 'Удалить'])
    wrapper.unmount()
  })

  it('renames and deletes a document with confirmation', async () => {
    signIn()
    const documents = [makeSummary(1, null, 1, 'Старое имя', 'NOTE')]
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith('/documents')) {
        return jsonResponse(documents)
      }
      if (method === 'PATCH' && url.endsWith('/documents/1')) {
        const body = JSON.parse(String(init?.body)) as { title: string }
        expect(body).toEqual({ title: 'Новое имя' })
        return jsonResponse({ ...documents[0]!, title: 'Новое имя' })
      }
      if (method === 'DELETE' && url.endsWith('/documents/1')) {
        return new Response(null, { status: 204 })
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const actionProject: ProjectDetail = { ...ownerProject, slug: 'tree-proekt-4' }
    const wrapper = await mountSuspended(DocumentTree, {
      props: { project: actionProject },
      route: '/app/project/tree-proekt-4/docs/1'
    })
    await settle()

    async function openActions(): Promise<void> {
      const trigger = wrapper.get('button[aria-label="Действия с документом"]')
      await trigger.trigger('pointerdown', { button: 0, ctrlKey: false })
      await trigger.trigger('click')
      await nextTick()
      await flushPromises()
    }

    await openActions()
    const renameItem = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="dropdown-menu-item"]')
    ).find((item) => item.textContent?.includes('Переименовать'))
    expect(renameItem).toBeDefined()
    renameItem!.click()
    await nextTick()
    await flushPromises()
    const renameDialog = document.body.querySelector<HTMLElement>('[role="dialog"]')
    expect(renameDialog).not.toBeNull()
    const renameInput = renameDialog!.querySelector<HTMLInputElement>('input')!
    setNativeValue(renameInput, 'Новое имя')
    renameDialog!
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(wrapper.text()).toContain('Новое имя')
    expect(wrapper.text()).not.toContain('Старое имя')
    cleanupOverlays()

    await openActions()
    const deleteItem = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="dropdown-menu-item"]')
    ).find((item) => item.textContent?.includes('Удалить'))
    expect(deleteItem).toBeDefined()
    deleteItem!.click()
    await nextTick()
    await flushPromises()
    const deleteDialog = document.body.querySelector<HTMLElement>('[role="dialog"]')
    expect(deleteDialog).not.toBeNull()
    expect(deleteDialog!.textContent).toContain('Новое имя')
    const confirm = Array.from(deleteDialog!.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.trim() === 'Удалить'
    )
    expect(confirm).toBeDefined()
    confirm!.click()
    await settle()

    expect(wrapper.text()).toContain('Пока нет документов')
    expect(navigateToMock).toHaveBeenCalledWith('/app/project/tree-proekt-4')
    wrapper.unmount()
  })

  it('reorders sibling documents by drag and drop', async () => {
    signIn()
    const environment = makeSummary(1, null, 1, 'Окружение', 'SECTION', 'ENVIRONMENT')
    const first = makeSummary(2, 1, 0, 'Первая заметка')
    const second = makeSummary(3, 1, 1, 'Вторая заметка')
    const initial = [environment, first, second]
    const reordered = [environment, { ...second, position: 0 }, { ...first, position: 1 }]
    const moveBodies: unknown[] = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith('/documents')) {
        return jsonResponse(initial)
      }
      if (method === 'PATCH' && url.endsWith('/documents/2/move')) {
        moveBodies.push(JSON.parse(String(init?.body)))
        return jsonResponse(reordered)
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(DocumentTree, {
      props: { project: { ...ownerProject, slug: 'tree-drag-reorder' } },
      route: '/app/project/tree-drag-reorder/docs/2'
    })
    await settle()

    const firstRow = wrapper.get('li[data-document-id="2"] > div')
    const secondRow = wrapper.get('li[data-document-id="3"] > div')
    expect(firstRow.attributes('draggable')).toBe('true')
    expect(wrapper.get('li[data-document-id="1"] > div').attributes('draggable')).not.toBe('true')
    setRowHeight(firstRow.element)
    setRowHeight(secondRow.element)
    const transfer = createDataTransfer()
    dispatchDrag(firstRow.element, 'dragstart', { dataTransfer: transfer })
    const dragOver = dispatchDrag(secondRow.element, 'dragover', {
      clientY: 30,
      dataTransfer: transfer
    })
    expect(dragOver.defaultPrevented).toBe(true)
    await nextTick()
    expect(secondRow.find('span.pointer-events-none').exists()).toBe(true)
    dispatchDrag(secondRow.element, 'drop', { clientY: 30, dataTransfer: transfer })
    dispatchDrag(firstRow.element, 'dragend', { dataTransfer: transfer })
    await settle()

    expect(moveBodies).toEqual([{ parentId: 1, position: 1 }])
    expect(
      wrapper.findAll('li[data-document-id]').map((item) => item.attributes('data-document-id'))
    ).toEqual(['1', '3', '2'])
    wrapper.unmount()
  })

  it('reparents on a valid drop and rejects invalid or dated Plot drops', async () => {
    signIn()
    const description = makeSummary(
      1,
      null,
      0,
      'Описание проекта',
      'SECTION',
      'PROJECT_DESCRIPTION'
    )
    const descriptionNote = makeSummary(2, 1, 0, 'Заметка описания')
    const environment = makeSummary(3, null, 1, 'Окружение', 'SECTION', 'ENVIRONMENT')
    const timeline = makeSummary(4, 3, 0, 'Таймлайн', 'TIMELINE')
    const noteToMove = makeSummary(5, 3, 1, 'Заметка для переноса')
    const plot = makeSummary(6, null, 2, 'Сюжет', 'SECTION', 'PLOT')
    const laterStory = makeSummary(
      7,
      6,
      0,
      'Поздняя история',
      'STORY',
      null,
      '2026-02-01',
      '2026-02-10'
    )
    const earlierStory = makeSummary(
      8,
      6,
      1,
      'Ранняя история',
      'STORY',
      null,
      '2026-01-01',
      '2026-01-10'
    )
    const plotNote = makeSummary(9, 6, 2, 'Заметка сюжета')
    const initial = [
      description,
      descriptionNote,
      environment,
      timeline,
      noteToMove,
      plot,
      laterStory,
      earlierStory,
      plotNote
    ]
    const moved = [
      description,
      descriptionNote,
      environment,
      timeline,
      { ...noteToMove, parentId: timeline.id, position: 0 },
      plot,
      laterStory,
      earlierStory,
      plotNote
    ]
    const moveBodies: unknown[] = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith('/documents')) {
        return jsonResponse(initial)
      }
      if (method === 'PATCH' && url.endsWith('/documents/5/move')) {
        moveBodies.push(JSON.parse(String(init?.body)))
        return jsonResponse(moved)
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(DocumentTree, {
      props: { project: { ...ownerProject, slug: 'tree-drag-reparent' } },
      route: '/app/project/tree-drag-reparent/docs/5'
    })
    await settle()

    const timelineRow = wrapper.get('li[data-document-id="4"] > div')
    const noteRow = wrapper.get('li[data-document-id="5"] > div')
    setRowHeight(timelineRow.element)
    setRowHeight(noteRow.element)
    const transfer = createDataTransfer()
    dispatchDrag(noteRow.element, 'dragstart', { dataTransfer: transfer })
    const insideOver = dispatchDrag(timelineRow.element, 'dragover', {
      clientY: 16,
      dataTransfer: transfer
    })
    expect(insideOver.defaultPrevented).toBe(true)
    dispatchDrag(timelineRow.element, 'drop', { clientY: 16, dataTransfer: transfer })
    dispatchDrag(noteRow.element, 'dragend', { dataTransfer: transfer })
    await settle()

    expect(moveBodies).toEqual([{ parentId: 4, position: 0 }])
    expect(wrapper.find('li[data-document-id="4"] ul li[data-document-id="5"]').exists()).toBe(true)

    const descriptionRow = wrapper.get('li[data-document-id="1"] > div')
    const movedTimelineRow = wrapper.get('li[data-document-id="4"] > div')
    const invalidTransfer = createDataTransfer()
    dispatchDrag(movedTimelineRow.element, 'dragstart', { dataTransfer: invalidTransfer })
    const invalidOver = dispatchDrag(descriptionRow.element, 'dragover', {
      clientY: 16,
      dataTransfer: invalidTransfer
    })
    expect(invalidOver.defaultPrevented).toBe(false)
    dispatchDrag(descriptionRow.element, 'drop', { clientY: 16, dataTransfer: invalidTransfer })
    dispatchDrag(movedTimelineRow.element, 'dragend', { dataTransfer: invalidTransfer })
    await settle()
    expect(moveBodies).toHaveLength(1)

    const plotRow = wrapper.get('li[data-document-id="6"] > div')
    await plotRow.get('button[aria-label="Развернуть"]').trigger('click')
    await nextTick()
    const laterRow = wrapper.get('li[data-document-id="7"] > div')
    const earlierRow = wrapper.get('li[data-document-id="8"] > div')
    setRowHeight(laterRow.element)
    setRowHeight(earlierRow.element)
    const datedTransfer = createDataTransfer()
    dispatchDrag(laterRow.element, 'dragstart', { dataTransfer: datedTransfer })
    const datedOver = dispatchDrag(earlierRow.element, 'dragover', {
      clientY: 1,
      dataTransfer: datedTransfer
    })
    expect(datedOver.defaultPrevented).toBe(false)
    dispatchDrag(earlierRow.element, 'drop', { clientY: 1, dataTransfer: datedTransfer })
    dispatchDrag(laterRow.element, 'dragend', { dataTransfer: datedTransfer })
    await settle()
    expect(moveBodies).toHaveLength(1)

    wrapper.unmount()
  })

  it('shows a localized error and keeps the tree unchanged when a move fails', async () => {
    signIn()
    const environment = makeSummary(1, null, 1, 'Окружение', 'SECTION', 'ENVIRONMENT')
    const first = makeSummary(2, 1, 0, 'Первая заметка')
    const second = makeSummary(3, 1, 1, 'Вторая заметка')
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (method === 'GET' && url.endsWith('/documents')) {
        return jsonResponse([environment, first, second])
      }
      if (method === 'PATCH' && url.endsWith('/documents/2/move')) {
        expect(JSON.parse(String(init?.body))).toEqual({ parentId: 1, position: 1 })
        return apiError(400, 'document_move_invalid', 'Invalid move')
      }
      throw new Error(`Unexpected request: ${method} ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(DocumentTree, {
      props: { project: { ...ownerProject, slug: 'tree-drag-error' } },
      route: '/app/project/tree-drag-error/docs/2'
    })
    await settle()

    const firstRow = wrapper.get('li[data-document-id="2"] > div')
    const secondRow = wrapper.get('li[data-document-id="3"] > div')
    setRowHeight(firstRow.element)
    setRowHeight(secondRow.element)
    const transfer = createDataTransfer()
    dispatchDrag(firstRow.element, 'dragstart', { dataTransfer: transfer })
    dispatchDrag(secondRow.element, 'dragover', { clientY: 30, dataTransfer: transfer })
    dispatchDrag(secondRow.element, 'drop', { clientY: 30, dataTransfer: transfer })
    dispatchDrag(firstRow.element, 'dragend', { dataTransfer: transfer })
    await settle()

    expect(wrapper.text()).toContain(
      'Документ нельзя переместить внутрь себя или собственного подраздела.'
    )
    expect(
      wrapper.findAll('li[data-document-id]').map((item) => item.attributes('data-document-id'))
    ).toEqual(['1', '2', '3'])
    wrapper.unmount()
  })
})
