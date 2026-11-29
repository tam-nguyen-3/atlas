import type { CompleteOnboarding, Profile, UpdateProfile } from "@atlas/shared";
import { HttpError } from "../errors.js";
import type { createProfileRepository } from "./repository.js";

type Repository = ReturnType<typeof createProfileRepository>;

function toProfile(row: Awaited<ReturnType<Repository["find"]>>): Profile {
  if (!row) throw new HttpError(401, "UNAUTHORIZED", "Sign in to continue.");
  const { user, city } = row;
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    cohort: user.cohort,
    avatarUrl: null,
    onboarded: user.onboardedAt !== null,
    currentCity: city,
  };
}

export function createProfileService(repository: Repository) {
  async function cityId(slug: string) {
    const id = await repository.findCityId(slug);
    if (!id)
      throw new HttpError(400, "VALIDATION_ERROR", "Choose a valid city.");
    return id;
  }
  return {
    async get(id: string) {
      return toProfile(await repository.find(id));
    },
    async update(id: string, { currentCitySlug, ...input }: UpdateProfile) {
      return toProfile(
        await repository.update(id, {
          ...input,
          ...(currentCitySlug !== undefined && {
            currentCityId:
              currentCitySlug === null ? null : await cityId(currentCitySlug),
          }),
        }),
      );
    },
    async completeOnboarding(id: string, input: CompleteOnboarding) {
      return toProfile(
        await repository.update(id, {
          cohort: input.cohort,
          currentCityId: await cityId(input.currentCitySlug),
          markOnboarded: true,
        }),
      );
    },
  };
}
