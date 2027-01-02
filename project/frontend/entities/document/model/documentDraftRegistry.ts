type DocumentDraftFlushHandler = () => Promise<void>

let flushHandler: DocumentDraftFlushHandler | null = null

export function registerDocumentDraftFlushHandler(handler: DocumentDraftFlushHandler): () => void {
  flushHandler = handler
  return () => {
    if (flushHandler === handler) {
      flushHandler = null
    }
  }
}

export async function flushActiveDocumentDraft(): Promise<void> {
  if (flushHandler) {
    await flushHandler()
  }
}
