<script setup lang="ts">
import { LoaderCircle } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Alert, AlertDescription } from '~~/shared/ui'

const props = defineProps<{
  modelValue: string
  readonly: boolean
  theme: 'light' | 'dark'
  editorLabel: string
  uploadImage: (file: File) => Promise<string>
  resolveImageUrl: (url: string) => Promise<string> | string
}>()

const emit = defineEmits<{
  'update:modelValue': [markdown: string]
}>()

const { t, locale } = useI18n()

const root = ref<HTMLElement | null>(null)
const ready = ref(false)
const initError = ref<string | null>(null)

type CrepeInstance = {
  create: () => Promise<unknown>
  destroy: () => Promise<unknown>
  setReadonly: (value: boolean) => unknown
  setTheme: (theme: string | undefined) => unknown
  setLocale: (locale: Record<string, string>) => unknown
  on: (fn: (api: CrepeListenerManager) => void) => unknown
}

type CrepeListenerManager = {
  markdownUpdated: (
    fn: (
      ctx: unknown,
      markdown: string,
      prevMarkdown: string,
      info: { origins: readonly (string | undefined)[] }
    ) => void
  ) => unknown
}

let crepe: CrepeInstance | null = null
let disposed = false

function crepeThemeName(theme: 'light' | 'dark'): string {
  return theme === 'dark' ? 'frame-dark' : 'frame'
}

function buildLocale(): Record<string, string> {
  const crepeKeys: Record<string, string> = {
    'common.confirm': 'confirm',
    'placeholder.text': 'placeholder',
    'format.bold': 'bold',
    'format.italic': 'italic',
    'format.strikethrough': 'strikethrough',
    'format.inlineCode': 'inlineCode',
    'format.inlineMath': 'inlineMath',
    'format.link': 'link',
    'format.footnote': 'footnote',
    'block.paragraph': 'paragraph',
    'block.heading1': 'heading1',
    'block.heading2': 'heading2',
    'block.heading3': 'heading3',
    'block.heading4': 'heading4',
    'block.heading5': 'heading5',
    'block.heading6': 'heading6',
    'block.quote': 'quote',
    'block.divider': 'divider',
    'block.bulletList': 'bulletList',
    'block.orderedList': 'orderedList',
    'block.taskList': 'taskList',
    'block.image': 'image',
    'block.table': 'table',
    'block.codeBlock': 'codeBlock',
    'block.mathBlock': 'mathBlock',
    'block.diagram': 'diagram',
    'block.frontmatter': 'frontmatter',
    'slashMenu.textGroup': 'slashTextGroup',
    'slashMenu.listGroup': 'slashListGroup',
    'slashMenu.advancedGroup': 'slashAdvancedGroup',
    'slashMenu.componentGroup': 'slashComponentGroup',
    'slashMenu.text': 'slashText',
    'slashMenu.bulletList': 'slashBulletList',
    'slashMenu.orderedList': 'slashOrderedList',
    'slashMenu.taskList': 'slashTaskList',
    'slashMenu.codeBlock': 'slashCodeBlock',
    'slashMenu.math': 'slashMath',
    'blockHandle.add': 'addBlock',
    'image.upload': 'upload',
    'image.uploadFile': 'uploadFile',
    'image.pasteLink': 'pasteLink',
    'image.caption': 'caption',
    'link.placeholder': 'linkPlaceholder',
    'link.copy': 'linkCopy',
    'link.edit': 'linkEdit',
    'link.remove': 'linkRemove',
    'code.searchLanguage': 'codeSearchLanguage',
    'code.noResult': 'codeNoResult',
    'code.noLanguage': 'codeNoLanguage',
    'code.copy': 'codeCopy',
    'code.edit': 'codeEdit',
    'code.hide': 'codeHide',
    'code.preview': 'codePreview',
    'code.previewLoading': 'codePreviewLoading',
    'table.addRow': 'tableAddRow',
    'table.addColumn': 'tableAddColumn',
    'table.deleteRow': 'tableDeleteRow',
    'table.deleteColumn': 'tableDeleteColumn',
    'table.alignLeft': 'tableAlignLeft',
    'table.alignCenter': 'tableAlignCenter',
    'table.alignRight': 'tableAlignRight'
  }
  const result: Record<string, string> = {}
  for (const [crepeKey, i18nKey] of Object.entries(crepeKeys)) {
    result[crepeKey] = t(`documents.editor.crepe.${i18nKey}`)
  }
  return result
}

const placeholderText = computed(() => t('documents.editor.placeholder'))

const crepeTheme = computed(() => crepeThemeName(props.theme))

async function initEditor(): Promise<void> {
  const container = root.value
  if (!container) {
    return
  }
  initError.value = null
  try {
    const [{ Crepe }, , ,] = await Promise.all([
      import('@milkdown/crepe'),
      import('@milkdown/crepe/theme/common/style.css'),
      import('@milkdown/crepe/theme/frame.css'),
      import('@milkdown/crepe/theme/frame-dark.css')
    ])
    if (disposed) {
      return
    }
    const instance = new Crepe({
      root: container,
      defaultValue: props.modelValue,
      theme: crepeTheme.value,
      preserveSource: true,
      ariaLabel: props.editorLabel,
      locale: buildLocale(),
      features: {
        [Crepe.Feature.TopBar]: false,
        [Crepe.Feature.AI]: false,
        [Crepe.Feature.Mdx]: false,
        [Crepe.Feature.Mermaid]: false
      },
      featureConfigs: {
        [Crepe.Feature.ImageBlock]: {
          onUpload: props.uploadImage,
          proxyDomURL: props.resolveImageUrl,
          resizable: false,
          maxWidth: 720,
          maxHeight: 540
        },
        [Crepe.Feature.Placeholder]: {
          text: placeholderText.value
        }
      }
    }) as unknown as CrepeInstance

    instance.on((listener) => {
      listener.markdownUpdated((_ctx, markdown, prevMarkdown) => {
        if (markdown !== prevMarkdown) {
          emit('update:modelValue', markdown)
        }
      })
    })
    instance.setReadonly(props.readonly)
    crepe = instance
    await instance.create()
    if (disposed) {
      await instance.destroy()
      return
    }
    ready.value = true
  } catch (cause) {
    console.error(cause)
    if (!disposed) {
      initError.value = t('documents.page.editorError')
    }
  }
}

watch(
  () => props.readonly,
  (value) => {
    crepe?.setReadonly(value)
  }
)

watch(crepeTheme, (value) => {
  crepe?.setTheme(value)
})

watch(locale, () => {
  crepe?.setLocale(buildLocale())
})

onMounted(() => {
  void initEditor()
})

onBeforeUnmount(() => {
  disposed = true
  const instance = crepe
  crepe = null
  if (instance) {
    void instance.destroy()
  }
})
</script>

<template>
  <div class="relative min-h-[60vh]">
    <div v-show="ready" ref="root" class="document-editor" />
    <div
      v-if="!ready && !initError"
      class="flex min-h-[60vh] items-center justify-center gap-2 text-sm text-muted-foreground"
    >
      <LoaderCircle class="size-4 animate-spin" />
      {{ t('documents.page.editorLoading') }}
    </div>
    <Alert v-else-if="initError" variant="destructive" class="my-6">
      <AlertDescription>{{ initError }}</AlertDescription>
    </Alert>
  </div>
</template>
