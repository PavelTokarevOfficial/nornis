import { defineConfig } from 'vitepress'
import { withMermaid } from 'vitepress-plugin-mermaid'

const ruSidebar = [
  {
    text: 'О проекте',
    collapsed: true,
    items: [
      { text: 'Index', link: '/about' }
    ]
  },
  {
    text: 'База агента',
    collapsed: true,
    items: [
      { text: 'Index', link: '/foundation/' },
      { text: 'Инженерные принципы', link: '/foundation/engineering-principles' },
      { text: 'Процесс разработки', link: '/foundation/development-process' },
      { text: 'Инициализация проекта', link: '/foundation/project-initialization' },
      { text: 'Требования и обсуждение', link: '/foundation/requirements' },
      { text: 'Ревью и тестирование', link: '/foundation/review-and-testing' },
      { text: 'Работа с Git', link: '/foundation/git' },
      { text: 'Работа с документацией', link: '/foundation/documentation' },
      { text: 'Стандарт документации', link: '/foundation/documentation-standard' },
      { text: 'Диаграммы', link: '/foundation/diagrams' }
    ]
  },
  {
    text: 'Процессы проекта',
    collapsed: true,
    items: [
      { text: 'Index', link: '/project-workflows/' }
    ]
  },
  {
    text: 'Архитектура',
    collapsed: true,
    items: [
      { text: 'Index', link: '/architecture/' },
      { text: 'Стиль интерфейса', link: '/architecture/ui-style' },
      { text: 'Shortcut', link: '/architecture/shortcut' }
    ]
  },
  {
    text: 'Спецификации',
    collapsed: true,
    items: [
      { text: 'Index', link: '/specifications/' },
      {
        text: 'Аутентификация',
        link: '/specifications/auth/',
        collapsed: false,
        items: [
          {
            text: 'Аутентификация и учётные записи',
            link: '/specifications/auth/authentication'
          }
        ]
      },
      {
        text: 'Проекты',
        link: '/specifications/projects/',
        collapsed: false,
        items: [
          {
            text: 'Рабочие пространства проектов',
            link: '/specifications/projects/project-workspaces'
          }
        ]
      },
      {
        text: 'Документы',
        link: '/specifications/documents/',
        collapsed: false,
        items: [
          {
            text: 'Документы проекта',
            link: '/specifications/documents/documents'
          }
        ]
      },
      {
        text: 'ИИ-ассистент',
        link: '/specifications/ai/',
        collapsed: false,
        items: [
          {
            text: 'ИИ-чаты рабочего пространства',
            link: '/specifications/ai/ai-chats'
          }
        ]
      },
      {
        text: 'Профиль',
        link: '/specifications/profile/',
        collapsed: false,
        items: [
          {
            text: 'Профиль пользователя',
            link: '/specifications/profile/profile'
          }
        ]
      }
    ]
  },
  {
    text: 'Деплой',
    collapsed: true,
    items: [
      { text: 'Index', link: '/deploy/' }
    ]
  }
]

const enSidebar = [
  {
    text: 'About project',
    collapsed: true,
    items: [
      { text: 'Index', link: '/en/about' }
    ]
  },
  {
    text: 'Agent Foundation',
    collapsed: true,
    items: [
      { text: 'Index', link: '/en/foundation/' },
      { text: 'Engineering Mindset', link: '/en/foundation/engineering-principles' },
      { text: 'Development process', link: '/en/foundation/development-process' },
      { text: 'Project initialization', link: '/en/foundation/project-initialization' },
      { text: 'Requirements and discussion', link: '/en/foundation/requirements' },
      { text: 'Review and testing', link: '/en/foundation/review-and-testing' },
      { text: 'Working with Git', link: '/en/foundation/git' },
      { text: 'Working with documentation', link: '/en/foundation/documentation' },
      { text: 'Documentation standard', link: '/en/foundation/documentation-standard' },
      { text: 'Diagrams', link: '/en/foundation/diagrams' }
    ]
  },
  {
    text: 'Project Workflows',
    collapsed: true,
    items: [
      { text: 'Index', link: '/en/project-workflows/' }
    ]
  },
  {
    text: 'Architecture',
    collapsed: true,
    items: [
      { text: 'Index', link: '/en/architecture/' },
      { text: 'UI style', link: '/en/architecture/ui-style' },
      { text: 'Shortcut', link: '/en/architecture/shortcut' }
    ]
  },
  {
    text: 'Specifications',
    collapsed: true,
    items: [
      { text: 'Index', link: '/en/specifications/' },
      {
        text: 'Authentication',
        link: '/en/specifications/auth/',
        collapsed: false,
        items: [
          {
            text: 'Authentication and accounts',
            link: '/en/specifications/auth/authentication'
          }
        ]
      },
      {
        text: 'Projects',
        link: '/en/specifications/projects/',
        collapsed: false,
        items: [
          {
            text: 'Project workspaces',
            link: '/en/specifications/projects/project-workspaces'
          }
        ]
      },
      {
        text: 'Documents',
        link: '/en/specifications/documents/',
        collapsed: false,
        items: [
          {
            text: 'Project documents',
            link: '/en/specifications/documents/documents'
          }
        ]
      },
      {
        text: 'AI assistant',
        link: '/en/specifications/ai/',
        collapsed: false,
        items: [
          {
            text: 'AI workspace chats',
            link: '/en/specifications/ai/ai-chats'
          }
        ]
      },
      {
        text: 'Profile',
        link: '/en/specifications/profile/',
        collapsed: false,
        items: [
          {
            text: 'User profile',
            link: '/en/specifications/profile/profile'
          }
        ]
      }
    ]
  },
  {
    text: 'Deploy',
    collapsed: true,
    items: [
      { text: 'Index', link: '/en/deploy/' }
    ]
  }
]

export default withMermaid(defineConfig({
  title: 'Project Docs',
  description: 'AI-ready project template documentation',
  base: process.env.BASE_PATH || '/',
  vite: {
    optimizeDeps: {
      // Mermaid is imported by the plugin from node_modules, outside Vite's initial scan.
      include: ['mermaid']
    }
  },
  rewrites: {
    'ru/:rest*': ':rest*'
  },
  locales: {
    root: {
      label: 'Русский',
      lang: 'ru-RU',
      themeConfig: {
        sidebar: ruSidebar,
        docFooter: { prev: 'Назад', next: 'Далее' },
        outline: { label: 'На этой странице' },
        returnToTopLabel: 'Наверх',
        sidebarMenuLabel: 'Меню',
        darkModeSwitchLabel: 'Оформление',
        langMenuLabel: 'Язык'
      }
    },
    en: {
      label: 'English',
      lang: 'en-US',
      link: '/en/',
      themeConfig: {
        sidebar: enSidebar
      }
    }
  },
  themeConfig: {
    socialLinks: []
  }
}))
