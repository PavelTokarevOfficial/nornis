<script setup lang="ts">
import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '~~/shared/ui'

defineProps<{
  open: boolean
  title: string
  error: string | null
  isSubmitting: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  confirm: []
}>()

const { t } = useI18n()
</script>

<template>
  <Dialog :open="open" @update:open="(value) => emit('update:open', value)">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{{ t('documents.delete.title') }}</DialogTitle>
        <DialogDescription>
          {{ t('documents.delete.description', { title }) }}
        </DialogDescription>
      </DialogHeader>

      <Alert v-if="error" variant="destructive">
        <AlertDescription>{{ error }}</AlertDescription>
      </Alert>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          :disabled="isSubmitting"
          @click="emit('update:open', false)"
        >
          {{ t('common.cancel') }}
        </Button>
        <Button
          type="button"
          variant="destructive"
          :disabled="isSubmitting"
          :aria-busy="isSubmitting"
          @click="emit('confirm')"
        >
          {{ isSubmitting ? t('documents.delete.deleting') : t('documents.delete.submit') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
