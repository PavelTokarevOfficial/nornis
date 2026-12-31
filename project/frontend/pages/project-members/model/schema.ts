import { z } from 'zod'

export type Translate = (key: string) => string

export function addProjectMemberSchema(t: Translate) {
  return z.object({
    nickname: z
      .string()
      .trim()
      .min(1, t('projects.members.validation.nicknameRequired'))
      .max(64, t('projects.members.validation.nicknameTooLong')),
    permission: z.enum(['READ', 'EDIT'])
  })
}

export type AddProjectMemberValues = z.infer<ReturnType<typeof addProjectMemberSchema>>
