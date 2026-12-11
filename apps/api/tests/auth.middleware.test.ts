import express from "express";
import request from "supertest";
import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  errorHandler,
} from "../src/middleware/error-handler.js";
import {
  requestIdMiddleware,
} from "../src/middleware/request-id.js";
import {
  AuthenticationError,
} from "../src/modules/auth/auth.errors.js";
import {
  createAuthMiddleware,
} from "../src/modules/auth/auth.middleware.js";
import {
  AuthService,
} from "../src/modules/auth/auth.service.js";

function createTestApp(
  service: AuthService,
) {
  const app = express();

  app.use(requestIdMiddleware);

  app.get(
    "/private",
    createAuthMiddleware(service),
    (_req, res) => {
      res.status(200).json({
        user: res.locals["authUser"],
        tenant: res.locals["tenant"],
      });
    },
  );

  app.use(errorHandler);

  return app;
}

describe("authentication middleware", () => {
  it("rejects requests without a bearer token", async () => {
    const verifyAccessToken = vi.fn();
    const syncProfile = vi.fn();

    const service = new AuthService({
      verifyAccessToken,
      syncProfile,
    });

    const response = await request(
      createTestApp(service),
    ).get("/private");

    expect(response.status).toBe(401);

    expect(response.body).toMatchObject({
      error: {
        code: "UNAUTHORIZED",
      },
    });

    expect(verifyAccessToken).not.toHaveBeenCalled();
    expect(syncProfile).not.toHaveBeenCalled();
  });

  it("rejects invalid access tokens", async () => {
    const verifyAccessToken = vi
      .fn()
      .mockRejectedValue(
        new AuthenticationError(),
      );

    const syncProfile = vi.fn();

    const service = new AuthService({
      verifyAccessToken,
      syncProfile,
    });

    const response = await request(
      createTestApp(service),
    )
      .get("/private")
      .set(
        "Authorization",
        "Bearer invalid-token",
      );

    expect(response.status).toBe(401);

    expect(response.body).toMatchObject({
      error: {
        code: "UNAUTHORIZED",
      },
    });

    expect(syncProfile).not.toHaveBeenCalled();
  });

  it("creates authenticated tenant context for valid users", async () => {
    const authenticatedUser = {
      id: "1dd1e323-4dca-4bb3-8f49-f816d7336ff7",
      email: "user@example.com",
    };

    const verifyAccessToken = vi
      .fn()
      .mockResolvedValue(authenticatedUser);

    const syncProfile = vi
      .fn()
      .mockResolvedValue(undefined);

    const service = new AuthService({
      verifyAccessToken,
      syncProfile,
    });

    const response = await request(
      createTestApp(service),
    )
      .get("/private")
      .set(
        "Authorization",
        "Bearer valid-token",
      );

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      user: authenticatedUser,

      tenant: {
        ownerId: authenticatedUser.id,
      },
    });

    expect(
      verifyAccessToken,
    ).toHaveBeenCalledWith("valid-token");

    expect(syncProfile).toHaveBeenCalledWith(
      authenticatedUser,
    );
  });

  it("rejects malformed authorization headers", async () => {
    const verifyAccessToken = vi.fn();
    const syncProfile = vi.fn();

    const service = new AuthService({
      verifyAccessToken,
      syncProfile,
    });

    const response = await request(
      createTestApp(service),
    )
      .get("/private")
      .set(
        "Authorization",
        "Basic something",
      );

    expect(response.status).toBe(401);

    expect(verifyAccessToken).not.toHaveBeenCalled();
  });
});