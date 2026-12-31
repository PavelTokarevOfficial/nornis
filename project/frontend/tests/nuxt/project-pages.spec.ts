import { flushPromises } from '@vue/test-utils'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectDetail } from '~~/entities/project'
import { clearSession, setSession } from '~~/shared/session'
import AppPage from '~/pages/app/index.vue'
import ProjectDetailPage from '~/pages/app/project/[slug]/index.vue'
import ProjectMembersPage from '~/pages/app/project/[slug]/members.vue'
import ProjectSettingsPage from '~/pages/app/project/[slug]/settings.vue'

const { navigateToMock } = vi.hoisted(() => ({ navigateToMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateToMock)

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

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 25))
  await flushPromises()
  await nextTick()
}

function signIn(): void {
  setSession({
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    user: { id: 1, email: 'user@gmail.com', nickname: 'user', role: 'USER', avatarUrl: null }
  })
}

async function openUserMenu(wrapper: Awaited<ReturnType<typeof mountSuspended>>): Promise<void> {
  const trigger = wrapper.get('button[aria-label="Меню пользователя"]')
  await trigger.trigger('pointerdown', { button: 0, ctrlKey: false })
  await trigger.trigger('click')
  await nextTick()
  await flushPromises()
}

function dropdownText(): string[] {
  return Array.from(
    document.body.querySelectorAll<HTMLElement>('[data-slot="dropdown-menu-item"]')
  ).map((item) => item.textContent?.trim() ?? '')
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

describe('project pages', () => {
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

  it('renders the owner project workspace with empty main area and full sidebar menu', async () => {
    signIn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url === 'http://localhost:3001/api/projects/moy-proekt') {
          return jsonResponse(ownerProject)
        }
        if (url === 'http://localhost:3001/api/projects/moy-proekt/documents') {
          return jsonResponse([])
        }
        throw new Error(`Unexpected request: ${url}`)
      })
    )

    const wrapper = await mountSuspended(ProjectDetailPage, {
      route: '/app/project/moy-proekt'
    })
    await settle()

    expect(wrapper.find('header').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Мой проект')
    expect(wrapper.get('a[href="/app"]').attributes('href')).toBe('/app')
    expect(
      wrapper
        .get('button[aria-label="Меню пользователя"] [data-slot="avatar"]')
        .attributes('data-size')
    ).toBe('lg')

    const sidebar = wrapper.get('[data-slot="sidebar"][data-state]')
    expect(sidebar.attributes('data-state')).toBe('expanded')
    await wrapper.get('button[data-slot="sidebar-trigger"]').trigger('click')
    await nextTick()
    expect(sidebar.attributes('data-state')).toBe('collapsed')
    expect(sidebar.attributes('data-collapsible')).toBe('icon')
    expect(sidebar.get('a[href="/app"] span:last-child').classes()).toContain(
      'group-data-[collapsible=icon]:hidden'
    )
    expect(sidebar.get('button[aria-label="Меню пользователя"] span.truncate').classes()).toContain(
      'group-data-[collapsible=icon]:hidden'
    )
    await wrapper.get('button[data-slot="sidebar-trigger"]').trigger('click')
    await nextTick()
    expect(sidebar.attributes('data-state')).toBe('expanded')

    await openUserMenu(wrapper)
    const items = dropdownText()
    expect(items).toContain('Настройки')
    expect(items).toContain('Участники')
    expect(items).toContain('Выйти')
    const submenuTriggers = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="dropdown-menu-sub-trigger"]')
    ).map((item) => item.textContent?.trim() ?? '')
    expect(submenuTriggers).toContain('Тема')
    expect(submenuTriggers).toContain('Язык')
    expect(document.body.querySelector('a[href="/app/project/moy-proekt/settings"]')).not.toBeNull()
    expect(document.body.querySelector('a[href="/app/project/moy-proekt/members"]')).not.toBeNull()

    wrapper.unmount()
  })

  it('hides owner navigation from members on a public project', async () => {
    signIn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.endsWith('/projects/moy-proekt/documents')) {
          return jsonResponse([])
        }
        if (url.endsWith('/projects/moy-proekt')) {
          return jsonResponse({ ...ownerProject, isOwner: false, myPermission: 'READ' })
        }
        throw new Error(`Unexpected request: ${url}`)
      })
    )

    const wrapper = await mountSuspended(ProjectDetailPage, {
      route: '/app/project/moy-proekt'
    })
    await settle()

    await openUserMenu(wrapper)
    const items = dropdownText()
    expect(items).not.toContain('Настройки')
    expect(items).not.toContain('Участники')
    expect(items).toContain('Выйти')
    const submenuTriggers = Array.from(
      document.body.querySelectorAll<HTMLElement>('[data-slot="dropdown-menu-sub-trigger"]')
    ).map((item) => item.textContent?.trim() ?? '')
    expect(submenuTriggers).toContain('Тема')
    expect(submenuTriggers).toContain('Язык')
    expect(document.body.querySelector('a[href="/app/project/moy-proekt/settings"]')).toBeNull()
    expect(document.body.querySelector('a[href="/app/project/moy-proekt/members"]')).toBeNull()

    wrapper.unmount()
  })

  it('shows a not-found state for private projects the user cannot access', async () => {
    signIn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => apiError(404, 'project_not_found', 'Project not found'))
    )

    const wrapper = await mountSuspended(ProjectDetailPage, {
      route: '/app/project/secret-project'
    })
    await settle()

    expect(wrapper.text()).toContain('Проект не найден')
    expect(wrapper.get('a[href="/app"]').text()).toContain('К проектам')
    expect(wrapper.find('button[aria-label="Меню пользователя"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('redirects non-owners away from settings and members pages', async () => {
    signIn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ ...ownerProject, isOwner: false, myPermission: 'READ' }))
    )

    const settings = await mountSuspended(ProjectSettingsPage, {
      route: '/app/project/moy-proekt/settings'
    })
    await settle()
    expect(navigateToMock).toHaveBeenCalledWith('/app/project/moy-proekt', { replace: true })
    expect(settings.find('form').exists()).toBe(false)
    settings.unmount()

    navigateToMock.mockReset()
    const members = await mountSuspended(ProjectMembersPage, {
      route: '/app/project/moy-proekt/members'
    })
    await settle()
    expect(navigateToMock).toHaveBeenCalledWith('/app/project/moy-proekt', { replace: true })
    expect(members.find('form').exists()).toBe(false)
    members.unmount()
  })

  it('renders settings and members pages for the owner', async () => {
    signIn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.endsWith('/projects/moy-proekt')) {
          return jsonResponse(ownerProject)
        }
        if (url.endsWith('/projects/moy-proekt/documents')) {
          return jsonResponse([])
        }
        if (url.endsWith('/projects/moy-proekt/members')) {
          return jsonResponse({
            owner: ownerProject.owner,
            members: ownerProject.members
          })
        }
        throw new Error(`Unexpected request: ${url}`)
      })
    )

    const settings = await mountSuspended(ProjectSettingsPage, {
      route: '/app/project/moy-proekt/settings'
    })
    await settle()
    expect(settings.text()).toContain('Настройки проекта')
    expect(settings.get<HTMLInputElement>('input[name="title"]').element.value).toBe('Мой проект')
    expect(settings.find('form').exists()).toBe(true)
    settings.unmount()

    const members = await mountSuspended(ProjectMembersPage, {
      route: '/app/project/moy-proekt/members'
    })
    await settle()
    expect(members.text()).toContain('Участники')
    expect(members.text()).toContain('anna')
    expect(members.find('form').exists()).toBe(true)
    members.unmount()
  })

  it('opens the created project from the projects page', async () => {
    signIn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse([]))
    )

    const wrapper = await mountSuspended(AppPage)
    await settle()
    const dialog = wrapper.findComponent({ name: 'CreateProjectDialog' })
    expect(dialog.exists()).toBe(true)
    dialog.vm.$emit('created', ownerProject)
    await settle()

    expect(navigateToMock).toHaveBeenCalledWith('/app/project/moy-proekt')

    wrapper.unmount()
  })
})
