import { cn } from 'cn'

export { cn }

export function getInitials(value: string): string {
  const parts = value
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean)
  if (parts.length === 0) {
    return '?'
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase()
  }
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase()
}
