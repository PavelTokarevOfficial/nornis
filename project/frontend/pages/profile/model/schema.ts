import { z } from 'zod'

export type Translate = (key: string) => string

export function profileInfoSchema(t: Translate, getOriginalEmail: () => string) {
  return z
    .object({
      nickname: z
        .string()
        .trim()
        .min(1, t('profile.validation.nicknameRequired'))
        .max(64, t('profile.validation.nicknameTooLong')),
      email: z
        .string()
        .trim()
        .email(t('profile.validation.emailInvalid'))
        .max(320, t('profile.validation.emailTooLong')),
      currentPassword: z.string().max(4096, t('profile.validation.passwordTooLong'))
    })
    .superRefine((values, context) => {
      const emailChanged = values.email.toLowerCase() !== getOriginalEmail().toLowerCase()
      if (emailChanged && values.currentPassword.length === 0) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['currentPassword'],
          message: t('profile.validation.currentPasswordRequired')
        })
      }
    })
}

export function changePasswordSchema(t: Translate) {
  return z
    .object({
      password: z
        .string()
        .min(1, t('profile.validation.passwordRequired'))
        .max(4096, t('profile.validation.passwordTooLong')),
      confirmPassword: z
        .string()
        .min(1, t('profile.validation.passwordConfirmRequired'))
        .max(4096, t('profile.validation.passwordTooLong'))
    })
    .refine((values) => values.password === values.confirmPassword, {
      path: ['confirmPassword'],
      message: t('profile.validation.passwordMismatch')
    })
}

export type ProfileInfoValues = z.infer<ReturnType<typeof profileInfoSchema>>
export type ChangePasswordValues = z.infer<ReturnType<typeof changePasswordSchema>>
