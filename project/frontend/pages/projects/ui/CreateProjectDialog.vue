<script setup lang="ts">
import { Plus } from '@lucide/vue'
import { CoverUploadField, type ProjectDetail } from '~~/entities/project'
import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { useCreateProject } from '../model/useCreateProject'

const emit = defineEmits<{
  created: [project: ProjectDetail]
}>()

const { t, open, cover, submitError, isSubmitting, coverError, submit } = useCreateProject(
  (project) => emit('created', project)
)
</script>

<template>
  <div>
    <Button type="button" @click="open = true">
      <Plus />
      {{ t('projects.create.open') }}
    </Button>
    <Dialog v-model:open="open">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{{ t('projects.create.title') }}</DialogTitle>
          <DialogDescription>{{ t('projects.create.description') }}</DialogDescription>
        </DialogHeader>

        <form class="flex flex-col gap-4" @submit="submit">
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
                    <RadioGroupItem id="create-visibility-public" value="PUBLIC" />
                    <div class="grid gap-1">
                      <label for="create-visibility-public" class="text-sm font-medium">
                        {{ t('projects.visibility.PUBLIC') }}
                      </label>
                      <span class="text-xs text-muted-foreground">
                        {{ t('projects.visibilityHints.PUBLIC') }}
                      </span>
                    </div>
                  </div>
                  <div class="flex items-start gap-2">
                    <RadioGroupItem id="create-visibility-private" value="PRIVATE" />
                    <div class="grid gap-1">
                      <label for="create-visibility-private" class="text-sm font-medium">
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

          <CoverUploadField v-model="cover" :error="coverError" />

          <DialogFooter>
            <Button type="button" variant="outline" :disabled="isSubmitting" @click="open = false">
              {{ t('common.cancel') }}
            </Button>
            <Button type="submit" :disabled="isSubmitting" :aria-busy="isSubmitting">
              {{ isSubmitting ? t('projects.create.submitting') : t('projects.create.submit') }}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </div>
</template>
