# 01 — Backend Foundation

> **DocLens Engineering Book — Backend Chapter 1**

This chapter explains the backend foundation of DocLens in simple English.

It covers what exists in the project after these commits:

| Commit | Purpose |
|---|---|
| `6d8c3af` | `chore: initialize monorepo and shared contracts` |
| `cadd0b9` | `feat: add database foundation and migrations` |
| `0415ab8` | `feat: add api foundation and middleware` |

Authentication is explained separately in:

`02_authentication_and_tenant_isolation.md`

---

# 1. What is DocLens?

DocLens is a private document intelligence system.

A user will eventually be able to:

```text
Sign up
   ↓
Upload PDF
   ↓
DocLens processes the PDF
   ↓
User asks questions
   ↓
DocLens searches only that user's document
   ↓
Gemini creates an answer
   ↓
Answer includes source citations
```

The most important product rule is:

> A wrong answer is worse than no answer.

This affects the complete architecture.

DocLens must prefer:

```text
Good evidence → answer

Weak evidence → abstain
```

instead of:

```text
Weak evidence → guess
```

---

# 2. Current Project Stage

At the end of this chapter, these foundations exist:

```mermaid
flowchart TD
    A[Monorepo] --> B[Shared TypeScript Config]
    A --> C[Shared Contracts]
    A --> D[Database Package]
    A --> E[Express API]

    D --> F[PostgreSQL]
    F --> G[pgvector]

    E --> H[Environment Validation]
    E --> I[Security Middleware]
    E --> J[Request IDs]
    E --> K[Structured Logging]
    E --> L[Health APIs]
    E --> M[OpenAPI / Swagger]
    E --> N[Central Error Handling]
    E --> O[Vitest + Supertest]

    style A stroke-width:3px
```

The following parts are **not implemented yet**:

```text
Document upload API
Document replacement API
Document deletion API
PDF extraction
Chunking
Embeddings
RAG retrieval
Gemini answer generation
Frontend
Deployment
```

They are later chapters.

---

# 3. Repository Structure

DocLens uses one Git repository with multiple applications and packages.

```text
DocLens/
│
├── apps/
│   ├── api/
│   │   ├── src/
│   │   └── tests/
│   │
│   └── web/
│
├── packages/
│   ├── contracts/
│   ├── database/
│   └── tsconfig/
│
├── docs/
├── fixtures/
│
├── docker-compose.dev.yml
├── pnpm-workspace.yaml
└── package.json
```

Visual view:

```mermaid
flowchart LR
    ROOT[DocLens Monorepo]

    ROOT --> WEB[apps/web]
    ROOT --> API[apps/api]

    ROOT --> CONTRACTS[packages/contracts]
    ROOT --> DATABASE[packages/database]
    ROOT --> TSCONFIG[packages/tsconfig]

    WEB -. future .-> CONTRACTS

    API --> CONTRACTS
    API --> DATABASE

    CONTRACTS --> TSCONFIG
    DATABASE --> TSCONFIG
    API --> TSCONFIG
```

---

# 4. Why One Monorepo?

We have:

```text
one product
one frontend
one backend
shared contracts
shared database package
shared TypeScript rules
```

A monorepo lets all of them evolve together.

Without a monorepo:

```text
frontend repo
    ↓
duplicate DTO types

backend repo
    ↓
different DTO types

database repo
    ↓
separate dependency management
```

With our structure:

```mermaid
flowchart TD
    A[Shared Zod Schema]
    A --> B[Backend Validation]
    A --> C[Frontend Types]
    A --> D[API Contract]

    B --> E[Same Meaning]
    C --> E
    D --> E
```

This reduces contract drift.

---

# 5. Backend Architecture Style

The backend uses:

> **Feature-based modular monolith with layered architecture, repository pattern, typed DTO contracts and infrastructure adapters.**

That sounds complicated, but the idea is simple.

DocLens is one backend application.

Inside that application, code is separated by responsibility.

```mermaid
flowchart TD
    HTTP[HTTP Request]

    HTTP --> ROUTE[Route]
    ROUTE --> MW[Middleware]
    MW --> CONTROLLER[Controller / Route Handler]
    CONTROLLER --> SERVICE[Service]
    SERVICE --> REPOSITORY[Repository]
    REPOSITORY --> DB[(PostgreSQL)]

    SERVICE --> ADAPTER[Infrastructure Adapter]
    ADAPTER --> EXT[Supabase / Gemini]

    DB --> REPOSITORY
    REPOSITORY --> SERVICE
    SERVICE --> CONTROLLER
    CONTROLLER --> HTTP
```

Not every small endpoint needs every layer.

For example:

```text
GET /health
```

does not need:

```text
controller
service
repository
```

because that would add complexity without adding value.

The architecture should remain structured, but not artificial.

---

# 6. Modular Monolith

DocLens is **not** using microservices.

Current architecture:

```mermaid
flowchart LR
    CLIENT[Client]

    subgraph API["DocLens API — One Deployable Backend"]
        AUTH[Auth Module]
        DOCS[Documents Module]
        CHAT[Chat Module]
        RAG[RAG Module]
    end

    CLIENT --> API
    API --> DB[(PostgreSQL)]
    API --> SUPA[Supabase]
    API --> GEMINI[Gemini]
```

At the moment only the foundation and Auth module exist.

Future modules stay inside this application unless there is a real reason to split them.

---

# 7. Shared TypeScript Configuration

All packages use strict TypeScript rules from:

```text
packages/tsconfig/
```

The goal is:

```mermaid
flowchart LR
    RULES[Shared Strict TS Rules]

    RULES --> API[API]
    RULES --> DB[Database]
    RULES --> CONTRACTS[Contracts]
    RULES --> WEB[Web]
```

Important rules include:

```text
strict = true
noUncheckedIndexedAccess = true
noUnusedLocals = true
noUnusedParameters = true
verbatimModuleSyntax = true
```

These rules catch many errors during development instead of production.

---

# 8. Shared Contracts

API contracts live in:

```text
packages/contracts
```

Zod is used for runtime schemas.

TypeScript types are inferred from the same schemas.

Conceptually:

```mermaid
flowchart TD
    SCHEMA[Zod Schema]

    SCHEMA --> VALIDATE[Runtime Validation]
    SCHEMA --> TYPE[TypeScript Type]

    VALIDATE --> API[Backend]
    TYPE --> API

    TYPE --> WEB[Frontend]
```

We avoid this:

```text
Backend interface
+
Frontend interface
+
API documentation definition
```

all describing the same object differently.

---

# 9. Database Technology

The database is:

```text
PostgreSQL
+
pgvector
+
Prisma
```

Each part has a separate purpose.

```mermaid
flowchart TD
    API[DocLens API]

    API --> PRISMA[Prisma]
    PRISMA --> PG[(PostgreSQL)]

    PG --> NORMAL[Users / Documents / Messages]
    PG --> FTS[Full Text Search]
    PG --> VECTOR[pgvector Embeddings]
```

PostgreSQL stores normal application data.

pgvector will later store embeddings used for semantic search.

Prisma provides typed database access and migrations.

---

# 10. Why PostgreSQL + pgvector?

A separate vector database is not needed for this assignment.

Our future RAG query needs both:

```text
normal relational filtering
AND
vector similarity
```

For example:

```text
Find chunks

WHERE
owner = current user
AND
document version = active version

ORDER BY
semantic similarity
```

Keeping this in PostgreSQL makes the architecture smaller.

```mermaid
flowchart LR
    QUERY[Search Request]

    QUERY --> FILTER[Tenant + Active Version Filter]
    FILTER --> VECTOR[Vector Similarity]
    FILTER --> TEXT[Full Text Search]

    VECTOR --> MERGE[Hybrid Ranking]
    TEXT --> MERGE

    MERGE --> RESULTS[Evidence]
```

The hybrid retrieval itself is not implemented yet.

The database foundation needed for it is already present.

---

# 11. Core Data Model

The current database contains these entities:

```mermaid
erDiagram

    UserProfile ||--o{ Document : owns
    UserProfile ||--o{ Conversation : owns

    Document ||--o{ DocumentVersion : has
    Document ||--o| DocumentVersion : active_version

    DocumentVersion ||--o{ DocumentChunk : contains

    Conversation ||--o{ Message : contains

    Message ||--o{ Citation : has
    DocumentChunk ||--o{ Citation : supports
```

This is one of the most important design decisions in DocLens.

---

# 12. UserProfile

A user profile represents an authenticated DocLens user.

Important fields:

```text
id
email
createdAt
updatedAt
```

The ID is a UUID.

Later this ID is connected directly to the verified Supabase user ID.

```mermaid
flowchart LR
    SUPA[Supabase User ID]

    SUPA --> PROFILE[user_profiles.id]

    PROFILE --> DOCUMENTS[Documents]
    PROFILE --> CONV[Conversations]
```

---

# 13. Document vs DocumentVersion

A document and a document version are different concepts.

Example:

```text
Document:
"Annual Report"

Versions:
v1 → annual-report-2025.pdf
v2 → corrected-annual-report-2025.pdf
v3 → final-annual-report-2025.pdf
```

Model:

```mermaid
flowchart TD
    DOC[Document]

    DOC --> V1[Version 1]
    DOC --> V2[Version 2]
    DOC --> V3[Version 3]

    DOC --> ACTIVE[activeVersionId]

    ACTIVE -. points to .-> V3
```

This lets DocLens replace a file without losing version history immediately.

Most importantly:

> RAG must eventually search only the active document version.

---

# 14. Document Lifecycle Foundation

The schema already defines lifecycle states.

Document:

```mermaid
stateDiagram-v2
    [*] --> PENDING_UPLOAD
    PENDING_UPLOAD --> UPLOADED
    UPLOADED --> PROCESSING
    PROCESSING --> READY
    PROCESSING --> FAILED
    READY --> DELETING
    DELETING --> DELETED
```

Document versions also support:

```text
SUPERSEDED
```

Future replacement flow:

```mermaid
flowchart LR
    OLD[Old Active Version]
    NEW[New Version]

    NEW --> PROCESS[Process]
    PROCESS --> CHECK{Successful?}

    CHECK -->|No| OLD
    CHECK -->|Yes| ACTIVATE[Activate New Version]

    ACTIVATE --> SUPER[Old Version → SUPERSEDED]
    ACTIVATE --> READY[New Version → READY]
```

This future behavior is not implemented yet.

The schema was designed so it can be implemented safely later.

---

# 15. DocumentChunk

A document version will eventually be split into chunks.

Each chunk currently supports:

```text
versionId
chunkIndex
pageNumber
content
tokenCount
metadata
embedding
```

Visual model:

```mermaid
flowchart TD
    PDF[PDF]

    PDF --> PAGE1[Page 1]
    PDF --> PAGE2[Page 2]

    PAGE1 --> C1[Chunk 1]
    PAGE1 --> C2[Chunk 2]

    PAGE2 --> C3[Chunk 3]

    C1 --> E1[Embedding]
    C2 --> E2[Embedding]
    C3 --> E3[Embedding]
```

The embedding column currently uses:

```text
vector(768)
```

The final embedding model must still be verified before the AI phase.

---

# 16. Conversation, Message and Citation

Future chat data follows:

```mermaid
flowchart TD
    CONV[Conversation]

    CONV --> M1[User Message]
    CONV --> M2[Assistant Message]

    M2 --> CIT1[Citation]
    M2 --> CIT2[Citation]

    CIT1 --> CHUNK1[Document Chunk]
    CIT2 --> CHUNK2[Document Chunk]
```

This is important because citations are stored as first-class database records.

A citation connects:

```text
Assistant Message
        ↕
Document Chunk
```

This supports traceable answers.

---

# 17. Database Migrations

Schema changes are managed using Prisma migrations.

We do **not** use production `db push`.

Flow:

```mermaid
flowchart LR
    CHANGE[Change Prisma Schema]

    CHANGE --> MIGRATION[Generate Migration]
    MIGRATION --> REVIEW[Review SQL]
    REVIEW --> DEV[Apply Locally]
    DEV --> GIT[Commit Migration]
    GIT --> PROD[Deploy Migration]
```

The first migration also enables:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
```

This enables pgvector.

---

# 18. Generated Prisma Client

Originally the generated Prisma client was accidentally committed.

It produced thousands of generated lines in Git.

We corrected this.

Current behavior:

```mermaid
flowchart TD
    SCHEMA[schema.prisma]

    SCHEMA --> GENERATE[prisma generate]
    GENERATE --> CLIENT[Generated Prisma Client]

    CLIENT --> BUILD[TypeScript Build]

    CLIENT -. ignored .-> GIT[Git]
```

Generated files are ignored by Git.

They can always be regenerated from the schema.

This keeps source control focused on source code.

---

# 19. Express API Foundation

The Express application starts in:

```text
apps/api/src/app.ts
```

The request pipeline currently looks like this:

```mermaid
flowchart TD
    REQUEST[HTTP Request]

    REQUEST --> HELMET[Helmet]
    HELMET --> CORS[CORS]
    CORS --> JSON[JSON Body Limit]
    JSON --> RID[Request ID]
    RID --> LOG[Pino HTTP Logging]
    LOG --> ROUTES[Application Routes]

    ROUTES --> FOUND{Route Found?}

    FOUND -->|Yes| RESPONSE[Response]
    FOUND -->|No| NOTFOUND[404 Handler]

    NOTFOUND --> ERROR[Central Error Handler]
    ROUTES -. Error .-> ERROR

    ERROR --> RESPONSE
```

---

# 20. Security Middleware

Helmet is enabled.

It adds common HTTP security headers.

Express also disables:

```text
X-Powered-By
```

This avoids advertising the backend framework unnecessarily.

---

# 21. Body Size Limits

JSON requests are limited to:

```text
1 MB
```

Why?

DocLens should never send large PDFs through Express request bodies.

Future uploads will use:

```mermaid
flowchart LR
    BROWSER[Browser]

    BROWSER --> API[Ask API for Upload Permission]
    API --> SIGNED[Signed Upload]

    BROWSER --> STORAGE[Upload Directly to Private Storage]

    STORAGE --> API2[API Confirms Upload]
```

This avoids serverless body-size and memory problems.

The upload flow itself is not implemented yet.

---

# 22. Environment Validation

Environment configuration is validated with Zod.

Current important variables include:

```text
NODE_ENV
PORT
DATABASE_URL
LOG_LEVEL
CORS_ORIGIN
SUPABASE_URL
SUPABASE_PUBLISHABLE_KEY
```

Concept:

```mermaid
flowchart TD
    ENV[Environment Variables]

    ENV --> ZOD[Zod Validation]

    ZOD -->|Valid| START[Start API]
    ZOD -->|Invalid| STOP[Fail Fast]
```

A production server should not silently start with broken configuration.

---

# 23. Request IDs

Every request receives an ID.

Example:

```text
x-request-id:
e7398099-3b34-4474-ba94-4491a083a79c
```

Flow:

```mermaid
sequenceDiagram
    participant C as Client
    participant API as DocLens API
    participant L as Logger

    C->>API: HTTP Request
    API->>API: Generate requestId
    API->>L: Log requestId
    API-->>C: Response + x-request-id
```

If an error happens, the same ID can appear in:

```text
client response
server logs
monitoring
```

This makes debugging easier.

---

# 24. Structured Logging

DocLens uses Pino.

Instead of logs like:

```text
something failed
```

we can produce structured information such as:

```json
{
  "requestId": "...",
  "method": "GET",
  "path": "/...",
  "statusCode": 401
}
```

Sensitive fields are configured for redaction.

Examples include:

```text
Authorization header
cookies
password
access token
refresh token
```

---

# 25. Error Handling

Errors go through one central handler.

```mermaid
flowchart TD
    ROUTE[Route / Service]

    ROUTE --> ERROR{Error?}

    ERROR -->|Known AppError| SAFE[Known Safe Error]
    ERROR -->|Unexpected| INTERNAL[Internal Error]

    SAFE --> CLIENT1[4xx Response]
    INTERNAL --> LOG[Detailed Server Log]
    LOG --> CLIENT2[Generic 500 Response]
```

The client should not receive:

```text
stack traces
database internals
secret values
implementation details
```

---

# 26. Health vs Readiness

DocLens has two different system endpoints.

## `/health`

Question:

> Is the API process alive?

Flow:

```mermaid
flowchart LR
    CHECK[GET /health]
    CHECK --> API[API Process]
    API --> OK[200 status: ok]
```

## `/ready`

Question:

> Can this API actually serve requests?

Current dependency check:

```mermaid
flowchart LR
    CHECK[GET /ready]

    CHECK --> API[API]
    API --> DB[(PostgreSQL)]

    DB -->|SELECT 1 works| READY[200 ready]
    DB -->|Unavailable| FAIL[503 not_ready]
```

This difference becomes useful for deployment and monitoring.

---

# 27. OpenAPI and Swagger

DocLens exposes:

```text
/openapi.json
/docs
```

`OpenAPI` does **not** mean OpenAI.

OpenAPI is an API documentation standard.

```mermaid
flowchart TD
    SPEC[OpenAPI Specification]

    SPEC --> JSON[/openapi.json]
    SPEC --> SWAGGER[/docs Swagger UI]

    SWAGGER --> DEV[Developer]
```

No OpenAI API key is used anywhere.

The AI provider planned for DocLens is Gemini.

---

# 28. Current API Endpoints

At this checkpoint:

| Endpoint | Purpose |
|---|---|
| `GET /health` | API liveness |
| `GET /ready` | API + database readiness |
| `GET /openapi.json` | OpenAPI specification |
| `GET /docs` | Swagger documentation |
| `GET /api/v1/auth/me` | Authenticated user information |

Authentication is covered in Chapter 2.

---

# 29. Testing Foundation

Testing uses:

```text
Vitest
+
Supertest
```

Current foundation tests verify:

```mermaid
flowchart TD
    TESTS[API Tests]

    TESTS --> H[Health]
    TESTS --> R[Database Readiness]
    TESTS --> N[404]
    TESTS --> O[OpenAPI]
    TESTS --> AUTH[Authentication Tests]
```

The API foundation tests verify:

```text
GET /health → 200

GET /ready → 200 when DB works

unknown route → structured 404

GET /openapi.json → valid OpenAPI metadata
```

---

# 30. Current Development Runtime

Local development currently looks like:

```mermaid
flowchart LR
    DEV[Developer]

    DEV --> PNPM[pnpm Workspace]
    PNPM --> API[Express API]

    API --> DOCKER[Docker]
    DOCKER --> PG[(PostgreSQL + pgvector)]
```

The local PostgreSQL container is provided by Docker Compose.

---

# 31. Current Backend Dependency Flow

```mermaid
flowchart TD
    API[apps/api]

    API --> CONTRACTS[@doclens/contracts]
    API --> DATABASE[@doclens/database]
    API --> TSCONFIG[@doclens/tsconfig]

    DATABASE --> PRISMA[Prisma]
    DATABASE --> PG[(PostgreSQL)]

    CONTRACTS --> ZOD[Zod]

    API --> EXPRESS[Express]
    API --> PINO[Pino]
    API --> SWAGGER[Swagger]
```

---

# 32. What We Deliberately Did Not Add

We avoided:

```text
Microservices
Kafka
Redis
Kubernetes
CQRS
Event sourcing
Enterprise DI framework
Separate vector database
LangChain
Multiple AI providers
Premature caching
Premature sharding
```

Why?

Because none of them currently solve a measured DocLens problem.

Architecture should solve real problems.

It should not exist only to look complex.

---

# 33. Foundation Commit Timeline

```mermaid
gitGraph
    commit id: "6d8c3af Monorepo + contracts"
    commit id: "cadd0b9 Database + migrations"
    commit id: "0415ab8 API foundation"
    commit id: "f976049 Auth + tenant isolation"
```

This chapter covers the first three commits.

The fourth is covered in Chapter 2.

---

# 34. Backend Foundation Mental Model

The easiest way to remember the current backend is:

```mermaid
flowchart TD
    CLIENT[Client]

    CLIENT --> API[Express API]

    API --> SECURITY[Security + Validation]
    API --> MODULES[Feature Modules]
    API --> LOGGING[Observability]

    MODULES --> REPOSITORIES[Repositories]
    REPOSITORIES --> PRISMA[Prisma]
    PRISMA --> DB[(PostgreSQL + pgvector)]

    API --> CONTRACTS[Shared Contracts]
```

In one sentence:

> DocLens is one strongly typed backend application with clear modules, a relational database, vector support, shared contracts, structured errors and production-ready request foundations.

---

# 35. What Comes Next

The backend foundation is complete.

The next implementation layers are:

```mermaid
flowchart LR
    FOUNDATION[Backend Foundation]
    FOUNDATION --> AUTH[Authentication]
    AUTH --> DOCS[Document Lifecycle]
    DOCS --> CHAT[Conversation API]
    CHAT --> RAG[RAG]
    RAG --> HARDEN[Security + Failure Modes]
```

Authentication already exists and is explained in the next chapter.

---

# End of Chapter

**Next:** `02_authentication_and_tenant_isolation.md`