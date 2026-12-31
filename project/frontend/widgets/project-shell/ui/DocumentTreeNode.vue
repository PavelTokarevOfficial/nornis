<script setup lang="ts">
import { ChevronRight, MoreHorizontal, Pencil, Plus, Trash2 } from '@lucide/vue'
import { computed } from 'vue'
import {
  allowedChildTypes,
  getDocumentDisplayTitle,
  getDocumentIcon,
  isSystemDocument,
  type DocumentSummary,
  type DocumentTreeNode
} from '~~/entities/document'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '~~/shared/ui'

const props = defineProps<{
  node: DocumentTreeNode
  slug: string
  activeId: number | null
  expandedIds: Set<number>
  canEdit: boolean
  depth: number
}>()

const emit = defineEmits<{
  toggle: [documentId: number]
  createChild: [parentId: number]
  rename: [document: DocumentSummary]
  remove: [document: DocumentSummary]
}>()

const { t } = useI18n()
const localePath = useLocalePath()

const expanded = computed(() => props.expandedIds.has(props.node.document.id))
const isActive = computed(() => props.activeId === props.node.document.id)
const hasChildren = computed(() => props.node.children.length > 0)
const icon = computed(() => getDocumentIcon(props.node.document))
const title = computed(() => getDocumentDisplayTitle(props.node.document, t))
const isSystem = computed(() => isSystemDocument(props.node.document))
const canCreateChild = computed(() => allowedChildTypes(props.node.document).length > 0)
</script>

<template>
  <li>
    <div
      class="group/document flex items-center gap-0.5 rounded-md pr-0.5"
      :class="
        isActive ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'hover:bg-sidebar-accent/60'
      "
      :style="{ paddingLeft: `${8 + depth * 16}px` }"
    >
      <NuxtLink
        :to="localePath(`/app/project/${slug}/docs/${node.document.id}`)"
        class="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 text-sm"
        :aria-current="isActive ? 'page' : undefined"
      >
        <span v-if="!isSystem" aria-hidden="true">{{ icon }}</span>
        <span class="truncate">{{ title }}</span>
      </NuxtLink>

      <button
        v-if="hasChildren"
        type="button"
        class="grid size-6 shrink-0 cursor-pointer place-items-center rounded-sm text-muted-foreground hover:bg-sidebar-accent"
        :aria-label="expanded ? t('documents.tree.collapse') : t('documents.tree.expand')"
        :aria-expanded="expanded"
        @click="emit('toggle', node.document.id)"
      >
        <ChevronRight class="size-3.5 transition-transform" :class="{ 'rotate-90': expanded }" />
      </button>
      <span v-else class="size-6 shrink-0" aria-hidden="true" />

      <DropdownMenu v-if="canEdit">
        <DropdownMenuTrigger as-child>
          <button
            type="button"
            class="grid size-6 shrink-0 cursor-pointer place-items-center rounded-sm text-muted-foreground opacity-0 hover:bg-sidebar-accent focus-visible:opacity-100 group-hover/document:opacity-100 data-[state=open]:opacity-100"
            :aria-label="t('documents.tree.actions')"
          >
            <MoreHorizontal class="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" class="w-48">
          <DropdownMenuItem
            v-if="canCreateChild"
            @select="emit('createChild', node.document.id)"
          >
            <Plus />
            {{ t('documents.tree.createChild') }}
          </DropdownMenuItem>
          <template v-if="!isSystem">
            <DropdownMenuItem @select="emit('rename', node.document)">
              <Pencil />
              {{ t('documents.tree.rename') }}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" @select="emit('remove', node.document)">
              <Trash2 />
              {{ t('documents.tree.delete') }}
            </DropdownMenuItem>
          </template>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>

    <ul v-if="expanded && hasChildren" class="mt-0.5 flex flex-col gap-0.5">
      <DocumentTreeNode
        v-for="child in node.children"
        :key="child.document.id"
        :node="child"
        :slug="slug"
        :active-id="activeId"
        :expanded-ids="expandedIds"
        :can-edit="canEdit"
        :depth="depth + 1"
        @toggle="emit('toggle', $event)"
        @create-child="emit('createChild', $event)"
        @rename="emit('rename', $event)"
        @remove="emit('remove', $event)"
      />
    </ul>
  </li>
</template>
