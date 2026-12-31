import { z } from 'zod'
import { DOCUMENT_TYPE_PRESETS } from './documentPresets'
import { isDatedDocumentType, isValidDateOnly } from './hierarchy'
import type { DocumentSelectableType } from './types'

export type Translate = (key: string) => string

const documentTypeValues = DOCUMENT_TYPE_PRESETS.map((preset) => preset.type) as [
  DocumentSelectableType,
  ...DocumentSelectableType[]
]

export function documentTitleSchema(t: Translate) {
  return z
    .string()
    .trim()
    .min(1, t('documents.validation.titleRequired'))
    .max(200, t('documents.validation.titleTooLong'))
}

export function documentPropertiesSchema(t: Translate) {
  return z
    .object({
      title: documentTitleSchema(t),
      type: z.enum(documentTypeValues),
      icon: z.string().trim().max(32, t('documents.validation.iconTooLong')),
      startDate: z.string().optional(),
      endDate: z.string().optional()
    })
    .superRefine((values, ctx) => {
      if (!isDatedDocumentType(values.type)) {
        return
      }
      const startDate = (values.startDate ?? '').trim()
      const endDate = (values.endDate ?? '').trim()
      const startValid = isValidDateOnly(startDate)
      const endValid = isValidDateOnly(endDate)

      if (startDate.length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['startDate'],
          message: t('documents.validation.startDateRequired')
        })
      } else if (!startValid) {
        ctx.addIssue({
          code: 'custom',
          path: ['startDate'],
          message: t('documents.validation.dateInvalid')
        })
      }

      if (endDate.length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: t('documents.validation.endDateRequired')
        })
      } else if (!endValid) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: t('documents.validation.dateInvalid')
        })
      }

      if (startValid && endValid && endDate < startDate) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: t('documents.validation.endBeforeStart')
        })
      }
    })
}

export type DocumentPropertiesValues = z.infer<ReturnType<typeof documentPropertiesSchema>>
