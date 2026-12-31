<script setup lang="ts">
import { ref, watch } from 'vue'
import { Cropper, type CropperResult } from 'vue-advanced-cropper'
import 'vue-advanced-cropper/dist/style.css'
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

const props = defineProps<{
  open: boolean
  sourceUrl: string | null
  saving?: boolean
  error?: string | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  confirm: [canvas: HTMLCanvasElement]
}>()

const { t } = useI18n()
const cropper = ref<{ getResult: () => CropperResult } | null>(null)
const localError = ref<string | null>(null)

watch(
  () => props.open,
  () => {
    localError.value = null
  }
)

function onConfirm(): void {
  const canvas = cropper.value?.getResult().canvas
  if (!canvas) {
    localError.value = t('profile.avatar.errors.crop')
    return
  }
  emit('confirm', canvas)
}
</script>

<template>
  <Dialog :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{{ t('profile.avatar.cropTitle') }}</DialogTitle>
        <DialogDescription>{{ t('profile.avatar.cropDescription') }}</DialogDescription>
      </DialogHeader>

      <div class="h-80 w-full overflow-hidden rounded-lg bg-muted">
        <Cropper
          v-if="sourceUrl"
          ref="cropper"
          :src="sourceUrl"
          :stencil-props="{ aspectRatio: 1 }"
          :auto-zoom="true"
          class="h-full w-full"
        />
      </div>

      <Alert v-if="error || localError" variant="destructive">
        <AlertDescription>{{ error ?? localError }}</AlertDescription>
      </Alert>

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          :disabled="saving"
          @click="emit('update:open', false)"
        >
          {{ t('common.cancel') }}
        </Button>
        <Button type="button" :disabled="saving" :aria-busy="saving" @click="onConfirm">
          {{ saving ? t('profile.avatar.cropSaving') : t('profile.avatar.cropConfirm') }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
