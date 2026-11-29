import { cohortSchema } from "@atlas/shared";
import { z } from "zod";

/** The class step: blank means no class. */
export const classFormSchema = z
  .object({ cohort: z.string() })
  .transform(({ cohort }) => ({ cohort: cohort.trim() || null }))
  .pipe(z.object({ cohort: cohortSchema }));

/** Keeps students who haven't onboarded on /welcome, and everyone else off it. */
export function onboardingRedirect(
  onboarded: boolean,
  pathname: string,
): "/welcome" | "/browse" | null {
  if (!onboarded) return pathname === "/welcome" ? null : "/welcome";
  return pathname === "/welcome" ? "/browse" : null;
}

/**
 * Where "Start exploring" leads. The default destination opens Browse on the
 * chosen city; anything more specific, such as a shared insight, is kept.
 */
export function welcomeDestination(returnTo: string, citySlug: string): string {
  return returnTo === "/browse"
    ? `/browse?${new URLSearchParams({ city: citySlug })}`
    : returnTo;
}
