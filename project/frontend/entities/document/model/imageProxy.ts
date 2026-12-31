import type { ApiClient } from '~~/shared/api'
import { fetchDocumentImage } from '../api/document.api'
import { isDocumentImageUrl } from './image'

export interface DocumentImageProxy {
  resolve: (url: string) => string | Promise<string>
  dispose: () => void
}

export function createDocumentImageProxy(api: ApiClient): DocumentImageProxy {
  const objectUrls = new Map<string, string>()
  const pending = new Map<string, Promise<string>>()
  let disposed = false

  function resolve(url: string): string | Promise<string> {
    if (!isDocumentImageUrl(url)) {
      return url
    }
    const cached = objectUrls.get(url)
    if (cached) {
      return cached
    }
    if (disposed) {
      return url
    }
    let request = pending.get(url)
    if (!request) {
      request = fetchDocumentImage(api, url)
        .then((blob) => {
          if (disposed) {
            return url
          }
          const objectUrl = URL.createObjectURL(blob)
          objectUrls.set(url, objectUrl)
          return objectUrl
        })
        .catch(() => url)
        .finally(() => {
          pending.delete(url)
        })
      pending.set(url, request)
    }
    return request
  }

  function dispose(): void {
    disposed = true
    pending.clear()
    for (const objectUrl of objectUrls.values()) {
      URL.revokeObjectURL(objectUrl)
    }
    objectUrls.clear()
  }

  return { resolve, dispose }
}
