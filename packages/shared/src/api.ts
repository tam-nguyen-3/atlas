import { z } from "zod";

export const displayNameSchema = z.string().trim().min(1).max(100);
export const cohortSchema = z
  .string()
  .regex(/^M[0-9]{2}$/)
  .nullable();
export const healthSchema = z.object({ status: z.literal("ok") });
export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});
export const citySlugSchema = z.string().trim().min(1);
// Kept separate from content.ts's citySchema, which imports from this module.
export const profileCitySchema = z.object({
  slug: z.string(),
  name: z.string(),
  timezone: z.string(),
});
export const profileSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  displayName: displayNameSchema,
  cohort: cohortSchema,
  avatarUrl: z.null(),
  onboarded: z.boolean(),
  // Private to the signed-in user; author objects never include it.
  currentCity: profileCitySchema.nullable(),
});
export const updateProfileSchema = z
  .strictObject({
    displayName: displayNameSchema.optional(),
    cohort: cohortSchema.optional(),
    currentCitySlug: citySlugSchema.nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "Provide a profile field");

export const completeOnboardingSchema = z.strictObject({
  cohort: cohortSchema,
  currentCitySlug: citySlugSchema,
});

export type Health = z.infer<typeof healthSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type UpdateProfile = z.infer<typeof updateProfileSchema>;
export type ProfileCity = z.infer<typeof profileCitySchema>;
export type CompleteOnboarding = z.infer<typeof completeOnboardingSchema>;
