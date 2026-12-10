import {
  createInsightSchema,
  placeSchema,
  updateProfileSchema,
} from "@atlas/shared";
import { z } from "zod";
const optional = (value: string) => value.trim() || null;
const draftPlaceSchema = placeSchema.extend({ name: z.string() });
export type DraftPlace = z.infer<typeof draftPlaceSchema>;

export const insightFormSchema = z
  .object({
    title: z.string(),
    body: z.string(),
    sourceUrl: z.string(),
    categorySlugs: z.array(z.string()),
    citySlugs: z.array(z.string()),
    places: z.array(draftPlaceSchema).default([]),
  })
  .transform(({ places, ...values }): z.input<typeof createInsightSchema> => ({
    ...values,
    title: optional(values.title),
    sourceUrl: optional(values.sourceUrl),
    places: places.map(({ googlePlaceId }) => ({ googlePlaceId })),
  }))
  .pipe(createInsightSchema);
export const profileFormSchema = z
  .object({
    displayName: z.string(),
    cohort: z.string(),
    currentCitySlug: z.string().optional(),
  })
  .transform((values): z.input<typeof updateProfileSchema> => ({
    displayName: values.displayName,
    cohort: optional(values.cohort),
    ...(values.currentCitySlug !== undefined && {
      currentCitySlug: optional(values.currentCitySlug),
    }),
  }))
  .pipe(updateProfileSchema);
