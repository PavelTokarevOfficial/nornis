import { z } from 'zod'

export type Translate = (key: string) => string

export function createProjectSchema(t: Translate) {
  return z.object({
    title: z
      .string()
      .trim()
      .min(1, t('projects.validation.titleRequired'))
      .max(120, t('projects.validation.titleTooLong')),
    description: z.string().trim().max(2000, t('projects.validation.descriptionTooLong')),
    visibility: z.enum(['PUBLIC', 'PRIVATE'])
  })
}

export type ProjectCreateValues = z.infer<ReturnType<typeof createProjectSchema>>
