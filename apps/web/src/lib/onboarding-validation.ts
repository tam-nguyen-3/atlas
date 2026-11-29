import { cohortSchema } from "@atlas/shared";
import { z } from "zod";
import { safeReturnTo } from "./auth-validation";

/** The class step: blank means no class. */
export const classFormSchema = z
  .object({ cohort: z.string() })
  .transform(({ cohort }) => ({ cohort: cohort.trim() || null }))
  .pipe(z.object({ cohort: cohortSchema }));

/**
 * Keeps students who haven't onboarded on /welcome, and sends everyone else
 * from /welcome to their original destination (Browse by default).
 */
export function onboardingRedirect(
  onboarded: boolean,
  pathname: string,
  returnTo?: unknown,
): string | null {
  if (!onboarded) return pathname === "/welcome" ? null : "/welcome";
  return pathname === "/welcome" ? safeReturnTo(returnTo) : null;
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
