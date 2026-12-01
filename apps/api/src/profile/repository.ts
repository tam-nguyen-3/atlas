import { eq, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { cities, users } from "../db/schema.js";

export interface ProfileChanges {
  displayName?: string;
  cohort?: string | null;
  currentCityId?: string | null;
  markOnboarded?: true;
}

export function createProfileRepository(db: Db) {
  async function find(id: string) {
    const [row] = await db
      .select({
        user: users,
        city: {
          slug: cities.slug,
          name: cities.name,
          timezone: cities.timezone,
        },
      })
      .from(users)
      .leftJoin(cities, eq(cities.id, users.currentCityId))
      .where(eq(users.id, id));
    return row;
  }
  return {
    find,
    async findCityId(slug: string) {
      const [city] = await db
        .select({ id: cities.id })
        .from(cities)
        .where(eq(cities.slug, slug));
      return city?.id;
    },
    async update(id: string, { markOnboarded, ...changes }: ProfileChanges) {
      const [user] = await db
        .update(users)
        .set({
          ...changes,
          ...(markOnboarded && {
            onboardedAt: sql`COALESCE(${users.onboardedAt}, now())`,
          }),
          updatedAt: new Date(),
        })
        .where(eq(users.id, id))
        .returning({ id: users.id });
      return user ? find(user.id) : undefined;
    },
  };
}
