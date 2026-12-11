import { prisma } from "@doclens/database";

import type { AuthenticatedUser } from "./auth.types.js";

export async function syncUserProfile(
  user: AuthenticatedUser,
): Promise<void> {
  await prisma.userProfile.upsert({
    where: {
      id: user.id,
    },

    create: {
      id: user.id,
      email: user.email,
    },

    update: {
      email: user.email,
    },
  });
}