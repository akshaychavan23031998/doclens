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

    "/api/v1/documents/upload-requests": {
      post: {
        summary:
          "Create a document and signed PDF upload",
        tags: ["Documents"],
        security: [
          {
            bearerAuth: [],
          },
        ],
        responses: {
          "201": {
            description:
              "Document and signed upload created",
          },
          "400": {
            description:
              "Invalid document metadata",
          },
          "401": {
            description:
              "Authentication required",
          },
        },
      },
    },

    "/api/v1/documents": {
      get: {
        summary:
          "List documents owned by the authenticated user",
        tags: ["Documents"],
        security: [
          {
            bearerAuth: [],
          },
        ],
        responses: {
          "200": {
            description:
              "Paginated document list",
          },
          "401": {
            description:
              "Authentication required",
          },
        },
      },
    },

    "/api/v1/documents/{documentId}": {
      get: {
        summary:
          "Get one owned document",
        tags: ["Documents"],
        security: [
          {
            bearerAuth: [],
          },
        ],
        responses: {
          "200": {
            description: "Document",
          },
          "404": {
            description:
              "Document not found",
          },
        },
      },

      delete: {
        summary:
          "Delete a document and its stored files",
        tags: ["Documents"],
        security: [
          {
            bearerAuth: [],
          },
        ],
        responses: {
          "204": {
            description:
              "Document deleted",
          },
          "404": {
            description:
              "Document not found",
          },
          "502": {
            description:
              "Storage cleanup failed",
          },
        },
      },
    },

    "/api/v1/documents/{documentId}/versions/upload-requests":
      {
        post: {
          summary:
            "Create a replacement document version",
          tags: ["Documents"],
          security: [
            {
              bearerAuth: [],
            },
          ],
          responses: {
            "201": {
              description:
                "Replacement version and signed upload created",
            },
            "404": {
              description:
                "Document not found",
            },
          },
        },
      },

    "/api/v1/documents/{documentId}/versions/{versionId}/confirm-upload":
      {
        post: {
          summary:
            "Confirm a completed private Storage upload",
          tags: ["Documents"],
          security: [
            {
              bearerAuth: [],
            },
          ],
          responses: {
            "200": {
              description:
                "Upload verified",
            },
            "404": {
              description:
                "Document or version not found",
            },
            "422": {
              description:
                "Uploaded object failed verification",
            },
          },
        },
      },

    "/api/v1/conversations": {
      post: {
        summary:
          "Create a conversation for one owned document",
        tags: ["Conversations"],
        security: [
          {
            bearerAuth: [],
          },
        ],
        responses: {
          "201": {
            description:
              "Conversation created",
          },
          "400": {
            description:
              "Invalid request",
          },
          "404": {
            description:
              "Document not found for this tenant",
          },
        },
      },

      get: {
        summary:
          "List conversations owned by the authenticated user",
        tags: ["Conversations"],
        security: [
          {
            bearerAuth: [],
          },
        ],
        responses: {
          "200": {
            description:
              "Paginated conversation list",
          },
        },
      },
    },

    "/api/v1/conversations/{conversationId}":
      {
        get: {
          summary:
            "Get a conversation and its messages",
          tags: ["Conversations"],
          security: [
            {
              bearerAuth: [],
            },
          ],
          responses: {
            "200": {
              description:
                "Conversation details",
            },
            "404": {
              description:
                "Conversation not found",
            },
          },
        },

        delete: {
          summary:
            "Delete a conversation",
          tags: ["Conversations"],
          security: [
            {
              bearerAuth: [],
            },
          ],
          responses: {
            "204": {
              description:
                "Conversation deleted",
            },
            "404": {
              description:
                "Conversation not found",
            },
          },
        },
      },

    "/api/v1/conversations/{conversationId}/messages":
      {
        post: {
          summary:
            "Append a user message to a conversation",
          tags: ["Conversations"],
          security: [
            {
              bearerAuth: [],
            },
          ],
          responses: {
            "201": {
              description:
                "User message created",
            },
            "400": {
              description:
                "Invalid message",
            },
            "404": {
              description:
                "Conversation not found",
            },
          },
        },
      },
  },
} as const;