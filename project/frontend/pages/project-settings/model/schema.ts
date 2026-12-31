import { z } from 'zod'

export type Translate = (key: string) => string

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function projectSettingsSchema(t: Translate) {
  return z.object({
    title: z
      .string()
      .trim()
      .min(1, t('projects.validation.titleRequired'))
      .max(120, t('projects.validation.titleTooLong')),
    description: z.string().trim().max(2000, t('projects.validation.descriptionTooLong')),
    visibility: z.enum(['PUBLIC', 'PRIVATE']),
    slug: z
      .string()
      .trim()
      .min(1, t('projects.validation.slugRequired'))
      .max(64, t('projects.validation.slugTooLong'))
      .regex(SLUG_PATTERN, t('projects.validation.slugInvalid'))
  })
}

export type ProjectSettingsValues = z.infer<ReturnType<typeof projectSettingsSchema>>
