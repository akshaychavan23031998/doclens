export const openApiSpec = {
  openapi: "3.1.0",

  info: {
    title: "DocLens API",
    version: "0.1.0",
    description:
      "Private, source-grounded document intelligence API for DocLens.",
  },

  servers: [
    {
      url: "http://localhost:4000",
      description: "Local development",
    },
  ],

  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },

  paths: {
    "/health": {
      get: {
        summary: "Liveness check",
        tags: ["System"],

        responses: {
          "200": {
            description:
              "API process is running",
          },
        },
      },
    },

    "/ready": {
      get: {
        summary: "Readiness check",
        tags: ["System"],

        responses: {
          "200": {
            description:
              "API dependencies are available",
          },

          "503": {
            description:
              "One or more dependencies are unavailable",
          },
        },
      },
    },

    "/api/v1/auth/me": {
      get: {
        summary:
          "Return the authenticated user",
        tags: ["Authentication"],

        security: [
          {
            bearerAuth: [],
          },
        ],

        responses: {
          "200": {
            description:
              "Authenticated user",
          },

          "401": {
            description:
              "Authentication required or token invalid",
          },
        },
      },
    },
  },
} as const;