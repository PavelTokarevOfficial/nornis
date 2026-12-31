<script setup lang="ts">
import { CoverUploadField, type ProjectDetail } from '~~/entities/project'
import {
  Alert,
  AlertDescription,
  Button,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  RadioGroup,
  RadioGroupItem,
  Textarea
} from '~~/shared/ui'
import { useProjectSettingsForm } from '../model/useProjectSettingsForm'

const props = defineProps<{
  project: ProjectDetail
}>()

const emit = defineEmits<{
  updated: [project: ProjectDetail]
}>()

const { t, cover, submitError, isSubmitting, coverError, submit } = useProjectSettingsForm(
  props.project,
  (updated) => emit('updated', updated)
)
</script>

<template>
  <form class="flex max-w-2xl flex-col gap-5" @submit="submit">
    <Alert v-if="submitError" variant="destructive">
      <AlertDescription>{{ submitError }}</AlertDescription>
    </Alert>

    <FormField v-slot="{ componentField }" name="title">
      <FormItem>
        <FormLabel>{{ t('projects.form.title') }}</FormLabel>
        <FormControl>
          <Input v-bind="componentField" :placeholder="t('projects.form.titlePlaceholder')" />
        </FormControl>
        <FormMessage />
      </FormItem>
    </FormField>

    <FormField v-slot="{ componentField }" name="description">
      <FormItem>
        <FormLabel>{{ t('projects.form.description') }}</FormLabel>
        <FormControl>
          <Textarea
            v-bind="componentField"
            :placeholder="t('projects.form.descriptionPlaceholder')"
          />
        </FormControl>
        <FormMessage />
      </FormItem>
    </FormField>

    <FormField v-slot="{ value, setValue }" name="visibility">
      <FormItem>
        <FormLabel>{{ t('projects.form.visibility') }}</FormLabel>
        <FormControl>
          <RadioGroup :model-value="value" class="gap-2" @update:model-value="setValue">
            <div class="flex items-start gap-2">
              <RadioGroupItem id="settings-visibility-public" value="PUBLIC" />
              <div class="grid gap-1">
                <label for="settings-visibility-public" class="text-sm font-medium">
                  {{ t('projects.visibility.PUBLIC') }}
                </label>
                <span class="text-xs text-muted-foreground">
                  {{ t('projects.visibilityHints.PUBLIC') }}
                </span>
              </div>
            </div>
            <div class="flex items-start gap-2">
              <RadioGroupItem id="settings-visibility-private" value="PRIVATE" />
              <div class="grid gap-1">
                <label for="settings-visibility-private" class="text-sm font-medium">
                  {{ t('projects.visibility.PRIVATE') }}
                </label>
                <span class="text-xs text-muted-foreground">
                  {{ t('projects.visibilityHints.PRIVATE') }}
                </span>
              </div>
            </div>
          </RadioGroup>
        </FormControl>
      </FormItem>
    </FormField>

    <FormField v-slot="{ componentField }" name="slug">
      <FormItem>
        <FormLabel>{{ t('projects.form.slug') }}</FormLabel>
        <FormControl>
          <Input v-bind="componentField" :placeholder="t('projects.form.slugPlaceholder')" />
        </FormControl>
        <p class="text-sm text-muted-foreground">{{ t('projects.form.slugHelp') }}</p>
        <FormMessage />
      </FormItem>
    </FormField>

    <CoverUploadField v-model="cover" :existing-cover-url="project.coverUrl" :error="coverError" />

    <div>
      <Button type="submit" :disabled="isSubmitting" :aria-busy="isSubmitting">
        {{ isSubmitting ? t('projects.settings.saving') : t('projects.settings.save') }}
      </Button>
    </div>
  </form>
</template>
