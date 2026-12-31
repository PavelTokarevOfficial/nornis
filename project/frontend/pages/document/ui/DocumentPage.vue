<script setup lang="ts">
import { ArrowLeft, ArrowRight, Check, LoaderCircle, SlidersHorizontal } from '@lucide/vue'
import {
  DocumentPropertiesDialog,
  getDocumentDisplayTitle,
  getDocumentIcon,
  isDatedDocumentType,
  isSystemDocument,
  type DocumentPropertiesValues
} from '~~/entities/document'
import { Alert, AlertDescription, Badge, Button } from '~~/shared/ui'
import { ProjectPageLayout } from '~~/widgets/project-shell'
import { useDocumentPage } from '../model/useDocumentPage'
import DocumentEditor from './DocumentEditor.vue'

const {
  t,
  localePath,
  session,
  slug,
  project,
  projectLoading,
  projectNotFound,
  projectError,
  loadProject,
  document,
  displayTitle,
  allowedPropertiesTypes,
  showPlotNavigation,
  previousDocument,
  nextDocument,
  loading,
  notFound,
  error,
  canEdit,
  theme,
  saveStatus,
  uploadError,
  propertiesOpen,
  propertiesError,
  propertiesSubmitting,
  loadDocument,
  onContentChange,
  saveNow,
  uploadImage,
  resolveImageUrl,
  openProperties,
  submitProperties
} = useDocumentPage()

function onSubmitProperties(values: DocumentPropertiesValues): void {
  void submitProperties(values)
}
</script>

<template>
  <div v-if="session" class="min-h-dvh bg-background">
    <ProjectPageLayout
      :project="project"
      :loading="projectLoading"
      :not-found="projectNotFound"
      :error="projectError"
      @retry="loadProject"
    >
      <div
        v-if="loading"
        class="flex flex-1 items-center justify-center gap-2 px-4 pt-16 pb-10 text-sm text-muted-foreground md:pt-10"
      >
        <LoaderCircle class="size-4 animate-spin" />
        {{ t('documents.page.loading') }}
      </div>

      <div
        v-else-if="notFound"
        class="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center"
      >
        <h1 class="text-2xl font-semibold tracking-tight">
          {{ t('documents.errors.notFound') }}
        </h1>
        <p class="text-muted-foreground">{{ t('documents.errors.notFoundDescription') }}</p>
        <Button as-child>
          <NuxtLink :to="localePath(`/app/project/${slug}`)">
            {{ t('documents.errors.backToProject') }}
          </NuxtLink>
        </Button>
      </div>

      <div v-else-if="error" class="mx-auto w-full max-w-2xl px-4 pt-16 pb-10 md:pt-10">
        <Alert variant="destructive">
          <AlertDescription class="flex flex-col items-start gap-3">
            <span>{{ error }}</span>
            <Button type="button" variant="outline" size="sm" @click="loadDocument">
              {{ t('documents.tree.retry') }}
            </Button>
          </AlertDescription>
        </Alert>
      </div>

      <div
        v-else-if="document"
        class="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 px-4 pt-16 pb-12 sm:px-6 md:pt-10"
      >
        <header class="flex flex-wrap items-start justify-between gap-4">
          <div class="flex min-w-0 items-start gap-3">
            <span
              class="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-card text-2xl"
              aria-hidden="true"
            >
              {{ getDocumentIcon(document) }}
            </span>
            <div class="min-w-0">
              <h1 class="text-2xl font-semibold tracking-tight break-words">
                {{ displayTitle }}
              </h1>
              <div class="mt-1.5 flex flex-wrap items-center gap-2">
                <Badge variant="outline">{{ t(`documents.types.${document.type}`) }}</Badge>
                <Badge
                  v-if="
                    isDatedDocumentType(document.type) &&
                    document.startDate &&
                    document.endDate
                  "
                  variant="outline"
                >
                  {{
                    t('documents.page.dateRange', {
                      start: document.startDate,
                      end: document.endDate
                    })
                  }}
                </Badge>
                <Badge v-if="!canEdit" variant="secondary">
                  {{ t('documents.page.readOnly') }}
                </Badge>
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <span
              v-if="canEdit"
              class="flex items-center gap-1.5 text-xs text-muted-foreground"
              aria-live="polite"
            >
              <template v-if="saveStatus === 'saving'">
                <LoaderCircle class="size-3.5 animate-spin" />
                {{ t('documents.page.status.saving') }}
              </template>
              <template v-else-if="saveStatus === 'saved'">
                <Check class="size-3.5" />
                {{ t('documents.page.status.saved') }}
              </template>
              <template v-else-if="saveStatus === 'error'">
                <span class="text-destructive">{{ t('documents.page.status.error') }}</span>
                <Button type="button" variant="outline" size="xs" @click="saveNow">
                  {{ t('documents.page.status.retry') }}
                </Button>
              </template>
            </span>
            <Button
              v-if="canEdit && !isSystemDocument(document)"
              type="button"
              variant="outline"
              size="sm"
              :aria-label="t('documents.properties.open')"
              @click="openProperties"
            >
              <SlidersHorizontal />
              {{ t('documents.properties.open') }}
            </Button>
          </div>
        </header>

        <Alert v-if="uploadError" variant="destructive">
          <AlertDescription>{{ uploadError }}</AlertDescription>
        </Alert>

        <DocumentEditor
          :key="document.id"
          :model-value="document.content"
          :readonly="!canEdit"
          :theme="theme"
          :editor-label="displayTitle ?? document.title"
          :upload-image="uploadImage"
          :resolve-image-url="resolveImageUrl"
          @update:model-value="onContentChange"
        />

        <nav
          v-if="showPlotNavigation"
          class="flex items-center justify-between gap-3 border-t border-border pt-4"
          :aria-label="t('documents.navigation.label')"
        >
          <Button
            v-if="previousDocument"
            type="button"
            variant="outline"
            :title="getDocumentDisplayTitle(previousDocument, t)"
            :aria-label="t('documents.navigation.previous')"
            as-child
          >
            <NuxtLink :to="localePath(`/app/project/${slug}/docs/${previousDocument.id}`)">
              <ArrowLeft />
              {{ t('documents.navigation.previous') }}
            </NuxtLink>
          </Button>
          <Button
            v-else
            type="button"
            variant="outline"
            disabled
            :aria-label="t('documents.navigation.previous')"
          >
            <ArrowLeft />
            {{ t('documents.navigation.previous') }}
          </Button>

          <Button
            v-if="nextDocument"
            type="button"
            variant="outline"
            class="ml-auto"
            :title="getDocumentDisplayTitle(nextDocument, t)"
            :aria-label="t('documents.navigation.next')"
            as-child
          >
            <NuxtLink :to="localePath(`/app/project/${slug}/docs/${nextDocument.id}`)">
              {{ t('documents.navigation.next') }}
              <ArrowRight />
            </NuxtLink>
          </Button>
          <Button
            v-else
            type="button"
            variant="outline"
            class="ml-auto"
            disabled
            :aria-label="t('documents.navigation.next')"
          >
            {{ t('documents.navigation.next') }}
            <ArrowRight />
          </Button>
        </nav>
      </div>

      <DocumentPropertiesDialog
        v-if="document && !isSystemDocument(document)"
        v-model:open="propertiesOpen"
        :title="t('documents.properties.title')"
        :description="t('documents.properties.description')"
        :submit-label="t('documents.properties.submit')"
        :submitting-label="t('documents.properties.submitting')"
        :submit-error="propertiesError"
        :is-submitting="propertiesSubmitting"
        :allowed-types="allowedPropertiesTypes"
        :initial-values="{
          title: document.title,
          type: document.type,
          icon: document.icon ?? '',
          startDate: document.startDate ?? '',
          endDate: document.endDate ?? ''
        }"
        @submit="onSubmitProperties"
      />
    </ProjectPageLayout>
  </div>
</template>
