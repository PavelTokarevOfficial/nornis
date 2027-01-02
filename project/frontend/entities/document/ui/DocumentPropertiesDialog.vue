<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod'
import { computed, watch } from 'vue'
import { useForm } from 'vee-validate'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '~~/shared/ui'
import { DOCUMENT_TYPE_PRESETS } from '../model/documentPresets'
import { isDatedDocumentType } from '../model/hierarchy'
import {
  documentPropertiesSchema,
  type DocumentPropertiesValues
} from '../model/schema'
import type { DocumentSelectableType, DocumentType } from '../model/types'

const props = defineProps<{
  open: boolean
  title: string
  description: string
  submitLabel: string
  submittingLabel: string
  submitError: string | null
  isSubmitting: boolean
  initialValues?: {
    title?: string
    type?: DocumentType
    startDate?: string
    endDate?: string
  }
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [values: DocumentPropertiesValues]
}>()

const { t } = useI18n()

const typeOptions = computed(() =>
  DOCUMENT_TYPE_PRESETS.map((preset) => ({
    type: preset.type as DocumentSelectableType,
    icon: preset.icon
  }))
)

const { handleSubmit, resetForm, values } = useForm<DocumentPropertiesValues>({
  validationSchema: toTypedSchema(documentPropertiesSchema(t)),
  initialValues: {
    title: '',
    type: 'NOTE',
    startDate: '',
    endDate: ''
  }
})

const datesVisible = computed(() => isDatedDocumentType(values.type))


const submit = handleSubmit((formValues) => {
  const payload: DocumentPropertiesValues = {
    title: formValues.title.trim(),
    type: formValues.type
  }
  if (isDatedDocumentType(formValues.type)) {
    payload.startDate = (formValues.startDate ?? '').trim()
    payload.endDate = (formValues.endDate ?? '').trim()
  }
  emit('submit', payload)
})

watch(
  () => props.open,
  (open) => {
    if (!open) {
      return
    }
    const initialType = props.initialValues?.type
    const selectedOption = typeOptions.value.find((option) => option.type === initialType)
    const type: DocumentSelectableType = selectedOption?.type ?? typeOptions.value[0]?.type ?? 'NOTE'
    resetForm({
      values: {
        title: props.initialValues?.title ?? '',
        type,
        startDate: props.initialValues?.startDate ?? '',
        endDate: props.initialValues?.endDate ?? ''
      }
    })
  },
  { immediate: true }
)
</script>

<template>
  <Dialog :open="open" @update:open="(value) => emit('update:open', value)">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{{ title }}</DialogTitle>
        <DialogDescription>{{ description }}</DialogDescription>
      </DialogHeader>

      <form class="flex flex-col gap-4" @submit="submit">
        <Alert v-if="submitError" variant="destructive">
          <AlertDescription>{{ submitError }}</AlertDescription>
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

        <FormField v-slot="{ value, setValue }" name="type">
          <FormItem>
            <FormLabel>{{ t('documents.form.type') }}</FormLabel>
            <FormControl>
              <Select :model-value="value" @update:model-value="setValue">
                <SelectTrigger class="w-full" :aria-label="t('documents.form.type')">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem
                    v-for="preset in typeOptions"
                    :key="preset.type"
                    :value="preset.type"
                  >
                    <component :is="preset.icon" class="size-4 shrink-0" aria-hidden="true" />
                    {{ t(`documents.types.${preset.type}`) }}
                  </SelectItem>
                </SelectContent>
              </Select>
            </FormControl>
            <FormMessage />
          </FormItem>
        </FormField>

        <template v-if="datesVisible">
          <div class="grid gap-4 sm:grid-cols-2">
            <FormField v-slot="{ componentField }" name="startDate">
              <FormItem>
                <FormLabel>{{ t('documents.form.startDate') }}</FormLabel>
                <FormControl>
                  <Input v-bind="componentField" type="date" />
                </FormControl>
                <FormMessage />
              </FormItem>
            </FormField>

            <FormField v-slot="{ componentField }" name="endDate">
              <FormItem>
                <FormLabel>{{ t('documents.form.endDate') }}</FormLabel>
                <FormControl>
                  <Input v-bind="componentField" type="date" />
                </FormControl>
                <FormMessage />
              </FormItem>
            </FormField>
          </div>
        </template>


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
            {{ isSubmitting ? submittingLabel : submitLabel }}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
</template>
