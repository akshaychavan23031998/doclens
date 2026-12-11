import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../src/app.js";

describe("API foundation", () => {
  const app = createApp();

  it("returns liveness status", async () => {
    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
    });

    expect(response.headers["x-request-id"]).toBeDefined();
  });

  it("returns readiness status when database is available", async () => {
    const response = await request(app).get("/ready");

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      status: "ready",
      dependencies: {
        database: "ok",
      },
    });
  });

  it("returns structured errors for unknown routes", async () => {
    const response = await request(app).get("/does-not-exist");

    expect(response.status).toBe(404);

    expect(response.body).toMatchObject({
      error: {
        code: "NOT_FOUND",
      },
    });

    expect(response.body.error.requestId).toBeDefined();
  });

  it("serves the OpenAPI specification", async () => {
    const response = await request(app).get("/openapi.json");

    expect(response.status).toBe(200);
    expect(response.body.openapi).toBe("3.1.0");
    expect(response.body.info.title).toBe("DocLens API");
  });
});