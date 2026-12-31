import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  MAX_COVER_BYTES,
  ProjectCover,
  addProjectMember,
  createProject,
  fetchProjectCover,
  searchUsers,
  updateProject,
  validateCoverFile
} from '~~/entities/project'
import { createProjectSchema } from '~~/pages/projects'
import { addProjectMemberSchema } from '~~/pages/project-members'
import { projectSettingsSchema, SLUG_PATTERN } from '~~/pages/project-settings'
import { createApiClient } from '~~/shared/api'
import { clearSession, setSession } from '~~/shared/session'

const BASE_URL = 'http://api.test/api'
const t = (key: string) => key

function makeFile(content: BlobPart[], type: string, name: string): File {
  return new File(content, name, { type })
}

describe('project domain validation', () => {
  it('validates cover format and size without transformations', () => {
    expect(validateCoverFile(makeFile(['jpeg'], 'image/jpeg', 'cover.jpg'))).toBeNull()
    expect(validateCoverFile(makeFile(['png'], 'image/png', 'cover.png'))).toBeNull()
    expect(validateCoverFile(makeFile(['webp'], 'image/webp', 'cover.webp'))).toBeNull()
    expect(validateCoverFile(makeFile([], 'image/png', 'empty.png'))).toBe('invalid_type')
    expect(validateCoverFile(makeFile(['gif'], 'image/gif', 'cover.gif'))).toBe('invalid_type')
    expect(validateCoverFile(makeFile(['svg'], 'image/svg+xml', 'cover.svg'))).toBe('invalid_type')

    const oversized = new File([new Uint8Array(MAX_COVER_BYTES + 1)], 'big.png', {
      type: 'image/png'
    })
    expect(validateCoverFile(oversized)).toBe('too_large')

    const boundary = new File([new Uint8Array(MAX_COVER_BYTES)], 'limit.png', {
      type: 'image/png'
    })
    expect(validateCoverFile(boundary)).toBeNull()
  })

  it('validates project create, settings and member forms', () => {
    const createSchema = createProjectSchema(t)
    expect(
      createSchema.safeParse({ title: '  ', description: '', visibility: 'PUBLIC' }).success
    ).toBe(false)
    expect(
      createSchema.safeParse({ title: 'Проект', description: '', visibility: 'PUBLIC' }).success
    ).toBe(true)
    expect(
      createSchema.safeParse({ title: 'x'.repeat(121), description: '', visibility: 'PUBLIC' })
        .success
    ).toBe(false)
    expect(
      createSchema.safeParse({ title: 'Проект', description: '', visibility: 'OTHER' }).success
    ).toBe(false)

    expect(SLUG_PATTERN.test('moy-proekt-2')).toBe(true)
    expect(SLUG_PATTERN.test('proekt')).toBe(true)
    for (const slug of [
      '',
      '-proekt',
      'proekt-',
      'a--b',
      'Moy-Proekt',
      'moy_proekt',
      'moy proekt'
    ]) {
      expect(SLUG_PATTERN.test(slug)).toBe(false)
    }
    const settingsSchema = projectSettingsSchema(t)
    expect(
      settingsSchema.safeParse({
        title: 'Проект',
        description: '',
        visibility: 'PRIVATE',
        slug: 'moy-proekt'
      }).success
    ).toBe(true)
    expect(
      settingsSchema.safeParse({
        title: 'Проект',
        description: '',
        visibility: 'PRIVATE',
        slug: 'a--b'
      }).success
    ).toBe(false)

    const memberSchema = addProjectMemberSchema(t)
    expect(memberSchema.safeParse({ nickname: ' user ', permission: 'READ' }).success).toBe(true)
    expect(memberSchema.safeParse({ nickname: '', permission: 'READ' }).success).toBe(false)
    expect(memberSchema.safeParse({ nickname: 'user', permission: 'ADMIN' }).success).toBe(false)
  })
})

describe('project API', () => {
  beforeEach(() => {
    localStorage.clear()
    clearSession()
    setSession({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      user: { id: 1, email: 'user@gmail.com', nickname: 'user', role: 'USER', avatarUrl: null }
    })
  })

  afterEach(() => {
    clearSession()
    localStorage.clear()
  })

  it('loads project covers as authenticated blobs', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(new Blob(['image'], { type: 'image/png' }), {
          status: 200,
          headers: { 'Content-Type': 'image/png' }
        })
    )
    const api = createApiClient({ baseUrl: BASE_URL, fetchFn: fetchMock })

    const blob = await fetchProjectCover(api, '/projects/moy-proekt/cover?v=3')

    expect(blob.type).toBe('image/png')
    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE_URL}/projects/moy-proekt/cover?v=3`,
      expect.objectContaining({
        headers: expect.any(Headers)
      })
    )
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(new Headers(call[1].headers).get('Authorization')).toBe('Bearer access-1')
  })

  it('sends multipart project payloads without overriding the boundary', async () => {
    const project = {
      id: 1,
      slug: 'moy-proekt',
      title: 'Мой проект',
      description: '',
      visibility: 'PUBLIC',
      owner: { id: 1, nickname: 'user', avatarUrl: null },
      members: [],
      coverUrl: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      isOwner: true,
      myPermission: null
    }
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(project), { status: 200 }))
    const api = createApiClient({ baseUrl: BASE_URL, fetchFn: fetchMock })
    const payload = new FormData()
    payload.append('title', 'Мой проект')
    payload.append('visibility', 'PUBLIC')

    await createProject(api, payload)
    await updateProject(api, 'moy-proekt', payload)

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `${BASE_URL}/projects`,
      expect.objectContaining({ method: 'POST', body: payload })
    )
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `${BASE_URL}/projects/moy-proekt`,
      expect.objectContaining({ method: 'PATCH', body: payload })
    )
    const firstInit = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]
    expect(new Headers(firstInit.headers).has('Content-Type')).toBe(false)
  })

  it('sends member and user search requests', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify([]), { status: 200 }))
    const api = createApiClient({ baseUrl: BASE_URL, fetchFn: fetchMock })

    await addProjectMember(api, 'moy-proekt', { nickname: 'anna', permission: 'EDIT' })
    await searchUsers(api, 'an na')

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `${BASE_URL}/projects/moy-proekt/members`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ nickname: 'anna', permission: 'EDIT' })
      })
    )
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      `${BASE_URL}/users/search?q=an%20na`,
      expect.objectContaining({ headers: expect.any(Headers) })
    )
  })
})

describe('project cover rendering', () => {
  beforeEach(() => {
    localStorage.clear()
    clearSession()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    clearSession()
    localStorage.clear()
  })

  it('renders a graceful placeholder when there is no cover or the request fails', async () => {
    setSession({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      user: { id: 1, email: 'user@gmail.com', nickname: 'user', role: 'USER', avatarUrl: null }
    })
    const fetchMock = vi.fn(async () => new Response(null, { status: 404 }))
    vi.stubGlobal('fetch', fetchMock)

    const empty = await mountSuspended(ProjectCover, { props: { coverUrl: null, alt: 'Проект' } })
    expect(empty.find('img').exists()).toBe(false)
    expect(empty.classes()).toContain('aspect-video')
    expect(fetchMock).not.toHaveBeenCalled()
    empty.unmount()

    const failed = await mountSuspended(ProjectCover, {
      props: { coverUrl: '/projects/moy-proekt/cover?v=1', alt: 'Проект' }
    })
    await flushPromises()
    expect(failed.find('img').exists()).toBe(false)
    expect(failed.classes()).toContain('aspect-video')
    failed.unmount()
  })

  it('renders the loaded cover with object-cover in a 16:9 frame', async () => {
    setSession({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      user: { id: 1, email: 'user@gmail.com', nickname: 'user', role: 'USER', avatarUrl: null }
    })
    const createObjectURL = vi.fn(() => 'blob:cover-1')
    const revokeObjectURL = vi.fn()
    const OriginalURL = globalThis.URL
    vi.stubGlobal(
      'URL',
      class extends OriginalURL {
        static override createObjectURL = createObjectURL
        static override revokeObjectURL = revokeObjectURL
      }
    )
    const fetchMock = vi.fn(
      async () =>
        new Response(new Blob(['image'], { type: 'image/png' }), {
          status: 200,
          headers: { 'Content-Type': 'image/png' }
        })
    )
    vi.stubGlobal('fetch', fetchMock)

    const wrapper = await mountSuspended(ProjectCover, {
      props: { coverUrl: '/projects/moy-proekt/cover?v=1', alt: 'Мой проект' }
    })
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(wrapper.classes()).toContain('aspect-video')
    const image = wrapper.get('img')
    expect(image.attributes('src')).toBe('blob:cover-1')
    expect(image.attributes('alt')).toBe('Мой проект')
    expect(image.classes()).toContain('object-cover')
    expect(image.classes()).toContain('w-full')
    expect(image.classes()).toContain('h-full')

    wrapper.unmount()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:cover-1')
  })
})
