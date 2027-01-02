<script setup lang="ts">
import { LoaderCircle } from '@lucide/vue'
import { computed, provide } from 'vue'
import { DocumentPropertiesDialog, type DocumentPropertiesValues } from '~~/entities/document'
import type { ProjectDetail } from '~~/entities/project'
import {
  Alert,
  AlertDescription,
  Button,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel
} from '~~/shared/ui'
import { documentTreeDragKey, useDocumentTree } from '../model/useDocumentTree'
import DocumentDeleteDialog from './DocumentDeleteDialog.vue'
import DocumentRenameDialog from './DocumentRenameDialog.vue'
import DocumentTreeNode from './DocumentTreeNode.vue'

const props = defineProps<{
  project: ProjectDetail
}>()

const {
  t,
  slug,
  canEdit,
  tree,
  loading,
  loadError,
  expandedIds,
  activeId,
  loadDocuments,
  toggleExpanded,
  createOpen,
  createParentTitle,
  createAllowedTypes,
  createError,
  createSubmitting,
  openCreate,
  submitCreate,
  renameOpen,
  renameTarget,
  renameError,
  renameSubmitting,
  openRename,
  submitRename,
  deleteOpen,
  deleteTarget,
  deleteError,
  deleteSubmitting,
  openDelete,
  submitDelete,
  drag,
  moveError
} = useDocumentTree(() => props.project)

provide(documentTreeDragKey, drag)

const createDescription = computed(() => {
  if (createParentTitle.value === null) {
    return t('documents.create.description')
  }
  return `${t('documents.create.description')} ${createParentTitle.value}`
})

function onCreateSubmit(values: DocumentPropertiesValues): void {
  void submitCreate(values)
}
</script>

<template>
  <SidebarGroup class="group-data-[collapsible=icon]:hidden">
    <div class="flex items-center justify-between gap-2">
      <SidebarGroupLabel class="flex-1 px-2">
        {{ t('documents.tree.title') }}
      </SidebarGroupLabel>
    </div>

    <SidebarGroupContent>
      <Alert v-if="moveError" variant="destructive" class="mx-1 mb-2 p-2">
        <AlertDescription class="text-xs">{{ moveError }}</AlertDescription>
      </Alert>
      <div
        v-if="loading && tree.length === 0"
        class="flex items-center gap-2 px-2 py-2 text-xs text-muted-foreground"
      >
        <LoaderCircle class="size-3.5 animate-spin" />
        {{ t('documents.tree.loading') }}
      </div>
      <Alert v-else-if="loadError" variant="destructive" class="mx-1 p-2">
        <AlertDescription class="flex flex-col items-start gap-2 text-xs">
          <span>{{ loadError }}</span>
          <Button type="button" variant="outline" size="sm" @click="loadDocuments(true)">
            {{ t('documents.tree.retry') }}
          </Button>
        </AlertDescription>
      </Alert>
      <p v-else-if="tree.length === 0" class="px-2 py-2 text-xs text-muted-foreground">
        {{ t('documents.tree.empty') }}
      </p>
      <ul v-else class="flex flex-col gap-0.5">
        <DocumentTreeNode
          v-for="node in tree"
          :key="node.document.id"
          :node="node"
          :slug="slug"
          :active-id="activeId"
          :expanded-ids="expandedIds"
          :can-edit="canEdit"
          :depth="0"
          @toggle="toggleExpanded"
          @create-child="openCreate"
          @rename="openRename"
          @remove="openDelete"
        />
      </ul>
    </SidebarGroupContent>
  </SidebarGroup>

  <DocumentPropertiesDialog
    v-model:open="createOpen"
    :title="t('documents.create.title')"
    :description="createDescription"
    :submit-label="t('documents.create.submit')"
    :submitting-label="t('documents.create.submitting')"
    :submit-error="createError"
    :is-submitting="createSubmitting"
    :allowed-types="createAllowedTypes"
    @submit="onCreateSubmit"
  />

  <DocumentRenameDialog
    v-model:open="renameOpen"
    :initial-title="renameTarget?.title ?? ''"
    :error="renameError"
    :is-submitting="renameSubmitting"
    @submit="submitRename"
  />

  <DocumentDeleteDialog
    v-model:open="deleteOpen"
    :title="deleteTarget?.title ?? ''"
    :error="deleteError"
    :is-submitting="deleteSubmitting"
    @confirm="submitDelete"
  />
</template>
