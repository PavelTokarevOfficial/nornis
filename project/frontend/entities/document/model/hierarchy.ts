import type { DocumentType } from './types'

export const DOCUMENT_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export type DatedDocumentType = 'STORY' | 'EVENT'

export function isDatedDocumentType(
  type: DocumentType | null | undefined
): type is DatedDocumentType {
  return type === 'STORY' || type === 'EVENT'
}

export function isValidDateOnly(value: string): boolean {
  if (!DOCUMENT_DATE_PATTERN.test(value)) {
    return false
  }
  const [year, month, day] = value.split('-').map(Number)
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    year < 1 ||
    month < 1 ||
    month > 12
  ) {
    return false
  }
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysInMonth = [
    31,
    leapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31
  ]
  const maxDay = daysInMonth[month - 1]
  return maxDay !== undefined && day >= 1 && day <= maxDay
}
