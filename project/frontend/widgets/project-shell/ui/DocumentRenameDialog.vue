<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod'
import { watch } from 'vue'
import { useForm } from 'vee-validate'
import { z } from 'zod'
import { documentTitleSchema } from '~~/entities/document'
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
  Input
} from '~~/shared/ui'

const props = defineProps<{
  open: boolean
  initialTitle: string
  error: string | null
  isSubmitting: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [title: string]
}>()

const { t } = useI18n()

const { handleSubmit, resetForm } = useForm<{ title: string }>({
  validationSchema: toTypedSchema(
    z.object({
      title: documentTitleSchema(t)
    })
  ),
  initialValues: { title: '' }
})

const submit = handleSubmit((values) => {
  emit('submit', values.title.trim())
})

watch(
  () => props.open,
  (open) => {
    if (open) {
      resetForm({ values: { title: props.initialTitle } })
    }
  },
  { immediate: true }
)
</script>

<template>
  <Dialog :open="open" @update:open="(value) => emit('update:open', value)">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{{ t('documents.rename.title') }}</DialogTitle>
        <DialogDescription>{{ t('documents.rename.description') }}</DialogDescription>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit="submit">
        <Alert v-if="error" variant="destructive">
          <AlertDescription>{{ error }}</AlertDescription>
        </Alert>

        <FormField v-slot="{ componentField }" name="title">
          <FormItem>
            <FormLabel>{{ t('documents.form.title') }}</FormLabel>
            <FormControl>
              <Input v-bind="componentField" :placeholder="t('documents.form.titlePlaceholder')" />
            </FormControl>
            <FormMessage />
          </FormItem>
        </FormField>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            :disabled="isSubmitting"
            @click="emit('update:open', false)"
          >
            {{ t('common.cancel') }}
          </Button>
          <Button type="submit" :disabled="isSubmitting" :aria-busy="isSubmitting">
            {{ isSubmitting ? t('documents.rename.submitting') : t('documents.rename.submit') }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
