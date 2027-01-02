<script setup lang="ts">
import { computed } from 'vue'
import {
  ArrowLeft,
  ArrowUp,
  FileText,
  MessageSquareText,
  Plus,
  Sparkles,
  Square,
  Trash2,
  X
} from '@lucide/vue'
import type { ProjectDetail } from '~~/entities/project'
import {
  Alert,
  AlertDescription,
  Bubble,
  BubbleContent,
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
  MarkdownContent,
  Message,
  MessageContent,
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner
} from '~~/shared/ui'
import { useAiChat } from '../model/useAiChat'
import type { AiMessage } from '../model/aiChat.types'
import AiAssistantActivity from './AiAssistantActivity.vue'
import AiChatDeleteDialog from './AiChatDeleteDialog.vue'

const props = defineProps<{
  project: ProjectDetail
}>()

const {
  t,
  canUse,
  open,
  showChatList,
  chats,
  chatsLoading,
  chatsError,
  models,
  modelsLoading,
  modelsError,
  updatingModel,
  selectedModelId,
  activeChatId,
  activeChat,
  messages,
  messagesLoading,
  messagesError,
  sending,
  assistantDelivered,
  draft,
  streamingText,
  streamingReasoning,
  streamingSteps,
  actionError,
  activeDocumentLabel,
  canSend,
  deleteOpen,
  deleteTarget,
  deleteError,
  deleteSubmitting,
  loadChats,
  loadModels,
  closePanel,
  togglePanel,
  openChatList,
  selectChat,
  createChat,
  changeModel,
  openDeleteChat,
  confirmDeleteChat,
  toolStepLabel,
  toolStepError,
  toolStepDocumentPath,
  send,
  stop
} = useAiChat(() => props.project)

const activeChatTitle = computed(() => activeChat.value?.title || t('ai.chats.untitled'))
const selectedModelValue = computed(() =>
  selectedModelId.value === null ? undefined : String(selectedModelId.value)
)

function messageAlign(message: AiMessage): 'start' | 'end' {
  return message.role === 'USER' ? 'end' : 'start'
}

function messageBubbleVariant(message: AiMessage): 'default' | 'muted' {
  return message.role === 'USER' ? 'default' : 'muted'
}

function onOpenDelete(chatId: number): void {
  openDeleteChat(chatId)
}

function retryActiveChat(): void {
  if (activeChatId.value !== null) {
    void selectChat(activeChatId.value)
  }
}

function onComposerKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault()
    void send()
  }
}

function onDeleteOpen(value: boolean): void {
  deleteOpen.value = value
}
</script>

<template>
  <template v-if="canUse">
    <Button
      v-if="!open"
      type="button"
      size="lg"
      class="fixed right-4 bottom-4 z-30 rounded-full"
      :aria-label="t('ai.open')"
      aria-controls="ai-chat-panel"
      :aria-expanded="open"
      @click="togglePanel"
    >
      <MessageSquareText />
      <span class="hidden sm:inline">{{ t('ai.open') }}</span>
    </Button>

    <aside
      id="ai-chat-panel"
      class="sticky top-0 flex h-svh shrink-0 overflow-hidden transition-[width] duration-300 ease-out motion-reduce:transition-none"
      :class="open ? 'w-full sm:w-[28rem]' : 'w-0'"
      :aria-label="t('ai.title')"
      :aria-hidden="!open"
      :inert="!open"
    >
      <div
        class="flex h-full w-full min-w-0 flex-col border-l border-border bg-background sm:w-[28rem]"
      >
        <div class="flex items-center gap-2 border-b border-border px-3 py-2.5">
          <template v-if="showChatList">
            <span
              class="grid size-7 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground"
            >
              <Sparkles class="size-4" />
            </span>
            <h2 class="min-w-0 flex-1 truncate text-sm font-semibold">{{ t('ai.title') }}</h2>
          </template>
          <template v-else>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              :disabled="sending"
              :aria-label="t('ai.backToChats')"
              @click="openChatList"
            >
              <ArrowLeft />
            </Button>
            <h2 class="min-w-0 flex-1 truncate text-sm font-semibold">{{ activeChatTitle }}</h2>
          </template>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            :aria-label="t('ai.close')"
            @click="closePanel"
          >
            <X />
          </Button>
        </div>

        <template v-if="showChatList">
          <div class="border-b border-border p-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              class="w-full"
              :disabled="sending"
              @click="createChat"
            >
              <Plus />
              {{ t('ai.newChat') }}
            </Button>
          </div>

          <div class="min-h-0 flex-1 overflow-y-auto">
            <Alert v-if="chatsError && chats.length === 0" variant="destructive" class="m-3">
              <AlertDescription class="flex flex-col items-start gap-2">
                <span>{{ chatsError }}</span>
                <Button type="button" variant="outline" size="sm" @click="loadChats">
                  {{ t('ai.chats.retry') }}
                </Button>
              </AlertDescription>
            </Alert>

            <div
              v-else-if="chatsLoading && chats.length === 0"
              class="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground"
            >
              <Spinner />
              {{ t('ai.chats.loading') }}
            </div>

            <Empty v-else-if="chats.length === 0" class="h-full border-0 p-6">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <MessageSquareText />
                </EmptyMedia>
                <EmptyTitle>{{ t('ai.chats.emptyTitle') }}</EmptyTitle>
                <EmptyDescription>{{ t('ai.chats.emptyDescription') }}</EmptyDescription>
              </EmptyHeader>
            </Empty>

            <ul v-else class="divide-y divide-border">
              <li
                v-for="chat in chats"
                :key="chat.id"
                :data-chat-id="chat.id"
                class="flex items-center gap-1 px-2 py-1"
              >
                <button
                  type="button"
                  data-chat-open
                  class="min-w-0 flex-1 rounded-md px-2 py-2 text-left text-sm transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
                  :disabled="sending"
                  @click="selectChat(chat.id)"
                >
                  <span class="block truncate">
                    {{ chat.title || t('ai.chats.untitled') }}
                  </span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  :disabled="sending"
                  :aria-label="
                    t('ai.delete.actionFor', {
                      title: chat.title || t('ai.chats.untitled')
                    })
                  "
                  @click="onOpenDelete(chat.id)"
                >
                  <Trash2 />
                </Button>
              </li>
            </ul>
          </div>

          <div v-if="actionError" class="border-t border-border px-3 py-2">
            <Alert variant="destructive" class="p-2">
              <AlertDescription class="text-xs">{{ actionError }}</AlertDescription>
            </Alert>
          </div>
        </template>

        <template v-else>
          <div
            v-if="activeDocumentLabel"
            class="flex items-center gap-2 border-b border-border px-3 py-2 text-xs text-muted-foreground"
          >
            <FileText class="size-3.5 shrink-0" />
            <span class="truncate">
              {{ t('ai.context.current', { title: activeDocumentLabel }) }}
            </span>
          </div>

          <div class="min-h-0 flex-1">
            <div
              v-if="messagesLoading"
              class="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground"
            >
              <Spinner />
              {{ t('ai.messages.loading') }}
            </div>

            <Alert v-else-if="messagesError" variant="destructive" class="m-3">
              <AlertDescription class="flex flex-col items-start gap-2">
                <span>{{ messagesError }}</span>
                <Button type="button" variant="outline" size="sm" @click="retryActiveChat">
                  {{ t('ai.messages.retry') }}
                </Button>
              </AlertDescription>
            </Alert>

            <Empty v-else-if="messages.length === 0 && !sending" class="h-full border-0 p-6">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <MessageSquareText />
                </EmptyMedia>
                <EmptyTitle>{{ t('ai.empty.title') }}</EmptyTitle>
                <EmptyDescription>{{ t('ai.empty.description') }}</EmptyDescription>
              </EmptyHeader>
            </Empty>

            <MessageScrollerProvider v-else :auto-scroll="true" default-scroll-position="end">
              <MessageScroller class="h-full">
                <MessageScrollerViewport class="px-4 py-4">
                  <MessageScrollerContent class="gap-4">
                    <MessageScrollerItem
                      v-for="message in messages"
                      :key="message.id"
                      :message-id="String(message.id)"
                    >
                      <Message :align="messageAlign(message)">
                        <MessageContent>
                          <AiAssistantActivity
                            v-if="
                              message.role === 'ASSISTANT' &&
                              (message.reasoning || message.steps.length > 0)
                            "
                            :reasoning="message.reasoning"
                            :steps="message.steps"
                            :step-label="toolStepLabel"
                            :step-error="toolStepError"
                            :step-path="toolStepDocumentPath"
                          />
                          <Bubble
                            v-if="message.content"
                            :variant="messageBubbleVariant(message)"
                            :align="messageAlign(message)"
                          >
                            <BubbleContent
                              :class="message.role === 'USER' ? 'whitespace-pre-wrap' : undefined"
                            >
                              <MarkdownContent
                                v-if="message.role === 'ASSISTANT'"
                                :content="message.content"
                              />
                              <template v-else>{{ message.content }}</template>
                            </BubbleContent>
                          </Bubble>
                        </MessageContent>
                      </Message>
                    </MessageScrollerItem>

                    <MessageScrollerItem
                      v-if="sending && !assistantDelivered"
                      message-id="streaming-assistant"
                      scroll-anchor
                    >
                      <Message align="start">
                        <MessageContent>
                          <AiAssistantActivity
                            v-if="streamingReasoning || streamingSteps.length > 0"
                            :reasoning="streamingReasoning"
                            :steps="streamingSteps"
                            streaming
                            :step-label="toolStepLabel"
                            :step-error="toolStepError"
                            :step-path="toolStepDocumentPath"
                          />
                          <Bubble v-if="streamingText.length > 0" variant="muted" align="start">
                            <BubbleContent>
                              <MarkdownContent :content="streamingText" />
                            </BubbleContent>
                          </Bubble>
                          <div
                            v-if="
                              streamingReasoning.length === 0 &&
                              streamingText.length === 0 &&
                              streamingSteps.length === 0
                            "
                            class="flex items-center gap-2 text-xs text-muted-foreground"
                          >
                            <Spinner class="size-3.5" />
                            {{ t('ai.messages.thinking') }}
                          </div>
                        </MessageContent>
                      </Message>
                    </MessageScrollerItem>
                  </MessageScrollerContent>
                </MessageScrollerViewport>
                <MessageScrollerButton />
              </MessageScroller>
            </MessageScrollerProvider>
          </div>

          <div v-if="actionError" class="border-t border-border px-3 py-2">
            <Alert variant="destructive" class="p-2">
              <AlertDescription class="text-xs">{{ actionError }}</AlertDescription>
            </Alert>
          </div>

          <form class="border-t border-border p-3" @submit.prevent="send">
            <InputGroup class="has-[>textarea]:h-auto">
              <InputGroupTextarea
                v-model="draft"
                rows="2"
                class="max-h-40"
                :placeholder="t('ai.composer.placeholder')"
                :aria-label="t('ai.composer.placeholder')"
                :disabled="sending"
                @keydown="onComposerKeydown"
              />
              <InputGroupAddon align="inline-end" class="self-end pb-1">
                <InputGroupButton
                  v-if="sending"
                  type="button"
                  size="icon-sm"
                  :aria-label="t('ai.stop')"
                  @click="stop"
                >
                  <Square />
                </InputGroupButton>
                <InputGroupButton
                  v-else
                  type="submit"
                  size="icon-sm"
                  :disabled="!canSend"
                  :aria-label="t('ai.send')"
                >
                  <ArrowUp />
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
            <div class="mt-2 flex min-h-7 items-center justify-between gap-2">
              <span class="shrink-0 text-xs text-muted-foreground">
                {{ t('ai.model.label') }}
              </span>
              <Select
                v-if="models.length > 0"
                :model-value="selectedModelValue"
                :disabled="sending || updatingModel || modelsLoading"
                @update:model-value="changeModel"
              >
                <SelectTrigger size="sm" class="min-w-0 max-w-56" :aria-label="t('ai.model.label')">
                  <SelectValue :placeholder="t('ai.model.placeholder')" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="model in models" :key="model.id" :value="String(model.id)">
                    {{ model.name }}
                  </SelectItem>
                </SelectContent>
              </Select>
              <span v-else-if="modelsLoading" class="text-xs text-muted-foreground">
                {{ t('ai.model.loading') }}
              </span>
              <div v-else-if="modelsError" class="flex min-w-0 items-center gap-2">
                <span class="truncate text-xs text-destructive">{{ modelsError }}</span>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  class="h-auto shrink-0 p-0"
                  @click="loadModels"
                >
                  {{ t('ai.chats.retry') }}
                </Button>
              </div>
              <span v-else class="text-xs text-muted-foreground">
                {{ t('ai.model.empty') }}
              </span>
            </div>
          </form>
        </template>
      </div>
    </aside>

    <AiChatDeleteDialog
      :open="deleteOpen"
      :title="deleteTarget?.title || t('ai.chats.untitled')"
      :error="deleteError"
      :is-submitting="deleteSubmitting"
      @update:open="onDeleteOpen"
      @confirm="confirmDeleteChat"
    />
  </template>
</template>
