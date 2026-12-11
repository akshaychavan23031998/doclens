import { verifySupabaseAccessToken } from "../../infrastructure/supabase/auth.client.js";
import { syncUserProfile } from "./profile.repository.js";

import type { AuthenticatedUser } from "./auth.types.js";

export interface AuthServiceDependencies {
  verifyAccessToken(
    accessToken: string,
  ): Promise<AuthenticatedUser>;

  syncProfile(
    user: AuthenticatedUser,
  ): Promise<void>;
}

const defaultDependencies: AuthServiceDependencies = {
  verifyAccessToken: verifySupabaseAccessToken,
  syncProfile: syncUserProfile,
};

export class AuthService {
  public constructor(
    private readonly dependencies: AuthServiceDependencies =
      defaultDependencies,
  ) {}

  public async authenticate(
    accessToken: string,
  ): Promise<AuthenticatedUser> {
    const user =
      await this.dependencies.verifyAccessToken(accessToken);

    await this.dependencies.syncProfile(user);

    return user;
  }
}

export const authService = new AuthService();