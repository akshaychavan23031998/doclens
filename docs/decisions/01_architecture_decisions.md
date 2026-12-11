# 01 — Architecture Decisions

> **DocLens Engineering Book — Architecture Decision Record**

This document explains the most important engineering choices behind DocLens.

It answers:

> Why did we build the system this way?

This document contains both:

- decisions already implemented
- future decisions that are currently locked but not implemented

Every future decision is clearly marked.

---

# 1. Architecture Goal

DocLens should be:

```text
Secure
Simple
Testable
Typed
Deployable
Observable
Easy to understand
Good enough for production-style engineering
```

It should **not** be complex only for the sake of complexity.

---

# 2. High-Level Architecture

```mermaid
flowchart LR
    USER[User]

    USER --> WEB[Next.js Web App]

    WEB --> API[Express API]

    API --> AUTH[Supabase Auth]
    API --> STORAGE[Supabase Private Storage]
    API --> DB[(PostgreSQL + pgvector)]
    API --> GEMINI[Gemini]

    subgraph MONOREPO[DocLens Monorepo]
        WEB
        API
        CONTRACTS[Shared Contracts]
        DATABASE[Database Package]
    end

    API --> CONTRACTS
    WEB --> CONTRACTS
    API --> DATABASE
```

Current implementation has:

```text
Monorepo                 ✅
Shared contracts         ✅
Database                 ✅
pgvector                 ✅
API foundation           ✅
Authentication boundary  ✅

Frontend                  ⏳
Storage flow              ⏳
Gemini                    ⏳
RAG                       ⏳
Deployment                ⏳
```

---

# 3. Decision Summary

| Decision | Choice | Status |
|---|---|---|
| Repository structure | pnpm monorepo | ✅ Implemented |
| Backend architecture | Modular monolith | ✅ Implemented |
| Backend language | TypeScript strict | ✅ Implemented |
| Backend framework | Express | ✅ Implemented |
| Database | PostgreSQL | ✅ Implemented |
| ORM | Prisma | ✅ Implemented |
| Vector storage | pgvector | ✅ Implemented foundation |
| Contracts | Zod + inferred TS | ✅ Implemented |
| Authentication | Supabase Auth | ✅ Foundation implemented |
| Tenant isolation | Trusted `user.id` → `TenantContext` | ✅ Implemented |
| Logging | Pino | ✅ Implemented |
| API docs | OpenAPI + Swagger | ✅ Implemented |
| Tests | Vitest + Supertest | ✅ Implemented |
| Storage | Supabase private Storage | ⏳ Planned |
| Upload strategy | Direct signed upload | ⏳ Planned |
| Frontend | Next.js App Router | ⏳ Planned |
| Server state | TanStack Query | ⏳ Planned |
| AI provider | Gemini | ⏳ Planned |
| Embeddings | Gemini embeddings | ⏳ Planned |
| Retrieval | PostgreSQL FTS + pgvector | ⏳ Planned |
| PDF extraction | PDF.js/custom layout logic | ⏳ Planned |
| Deployment | Vercel + Docker | ⏳ Planned |

---

# 4. Decision — Monorepo

## Choice

```text
pnpm workspace
```

## Why?

Frontend and backend share concepts.

```mermaid
flowchart TD
    CONTRACT[Document DTO]

    CONTRACT --> API[Backend]
    CONTRACT --> WEB[Frontend]

    CONFIG[TypeScript Config]
    CONFIG --> API
    CONFIG --> WEB
    CONFIG --> DB[Database]
```

Keeping everything together reduces duplicated types and version mismatch.

## Rejected

```text
Separate frontend repo
Separate backend repo
Separate database repo
```

For this product, that creates more coordination work without solving a real problem.

---

# 5. Decision — Modular Monolith

## Choice

One backend deployable.

```mermaid
flowchart TD
    API[Express Application]

    API --> AUTH[Auth Module]
    API --> DOCUMENTS[Documents Module]
    API --> CHAT[Chat Module]
    API --> RAG[RAG Module]
```

## Why?

DocLens is one product with tightly connected workflows.

Example:

```text
upload document
    ↓
process document
    ↓
retrieve chunks
    ↓
chat
```

Splitting this into network services too early would add:

```text
service discovery
network failures
distributed tracing
deployment complexity
cross-service contracts
```

without a measured need.

## Rejected

Microservices.

---

# 6. Decision — Feature-Based Modules

Modules are grouped around product features.

Example:

```text
modules/
├── auth/
├── documents/
└── conversations/
```

Rather than:

```text
controllers/
services/
repositories/
```

for the whole application.

Why?

Feature code stays close together.

```mermaid
flowchart LR
    AUTH[Auth Feature]

    AUTH --> ROUTE
    AUTH --> SERVICE
    AUTH --> REPOSITORY
    AUTH --> TYPES
```

---

# 7. Decision — Layered Architecture

For meaningful features:

```text
Route
  ↓
Middleware
  ↓
Controller / Handler
  ↓
Service
  ↓
Repository
  ↓
Database
```

But simple routes can remain simple.

Example:

```text
GET /health
```

does not need five artificial classes.

Rule:

> Add a layer when it protects a real responsibility.

---

# 8. Decision — Repository Pattern

Database operations belong behind repository functions where feature complexity requires it.

```mermaid
flowchart LR
    SERVICE[Service]

    SERVICE --> REPO[Repository]
    REPO --> PRISMA[Prisma]
    PRISMA --> DB[(PostgreSQL)]
```

The repository is responsible for application-focused queries.

Example:

```text
findDocumentForTenant()
```

instead of spreading Prisma filters across controllers.

---

# 9. Decision — No DAO Layer

Prisma already provides typed low-level database access.

Adding:

```text
Service
 ↓
Repository
 ↓
DAO
 ↓
Prisma
```

would currently duplicate responsibilities.

Our design is:

```text
Service
 ↓
Repository
 ↓
Prisma
```

If a real future need appears, this can change.

---

# 10. Decision — Strict TypeScript

Choice:

```text
TypeScript everywhere
strict mode
```

Why?

DocLens has many important states:

```text
DocumentStatus
DocumentVersionStatus
MessageRole
API DTOs
Auth context
RAG results
Citations
```

Type errors around these objects can become security or correctness problems.

Strict TypeScript moves many failures earlier.

```mermaid
flowchart LR
    BUG[Invalid Data Shape]

    BUG --> TS[TypeScript]

    TS -->|Caught| DEV[Development]
    TS -->|Not caught| RUNTIME[Runtime]

    style DEV stroke-width:3px
```

Goal: catch as much as possible before runtime.

---

# 11. Decision — Zod Contracts

Use:

```text
Zod schema
       ↓
runtime validation
       +
TypeScript type
```

One definition provides both.

```mermaid
flowchart TD
    ZOD[Zod Contract]

    ZOD --> SERVER[Server Validation]
    ZOD --> TYPES[TS Types]

    TYPES --> API
    TYPES --> WEB
```

---

# 12. Decision — PostgreSQL

DocLens needs relational data:

```text
users
documents
versions
conversations
messages
citations
```

These relationships naturally fit PostgreSQL.

```mermaid
erDiagram
    USER ||--o{ DOCUMENT : owns
    USER ||--o{ CONVERSATION : owns
    DOCUMENT ||--o{ VERSION : contains
    VERSION ||--o{ CHUNK : contains
    CONVERSATION ||--o{ MESSAGE : contains
```

---

# 13. Decision — pgvector

DocLens also needs semantic search.

Instead of creating a second vector database:

```text
PostgreSQL
+
pgvector
```

supports both relational and vector data.

```mermaid
flowchart LR
    DB[(PostgreSQL)]

    DB --> RELATIONAL[Relational Data]
    DB --> FTS[Full Text Search]
    DB --> VECTOR[Vector Similarity]
```

This keeps tenant filtering and retrieval closer together.

---

# 14. Decision — Prisma

Prisma provides:

```text
typed database access
schema
migrations
relations
generated client
```

Architecture:

```mermaid
flowchart LR
    SCHEMA[schema.prisma]

    SCHEMA --> MIGRATIONS[SQL Migrations]
    SCHEMA --> CLIENT[Generated Client]

    CLIENT --> API[API]
    MIGRATIONS --> DB[(PostgreSQL)]
```

---

# 15. Decision — Migrations Instead of `db push`

Production schema changes must be reviewable.

Therefore:

```text
schema change
    ↓
migration SQL
    ↓
review
    ↓
commit
    ↓
deployment
```

Not:

```text
change schema
    ↓
directly mutate production
```

---

# 16. Decision — Do Not Commit Generated Prisma Client

Generated files are reproducible.

Source:

```text
schema.prisma
```

Output:

```text
generated Prisma client
```

So Git tracks the source, not thousands of generated lines.

```mermaid
flowchart LR
    SOURCE[Prisma Schema]

    SOURCE --> GENERATE[prisma generate]

    GENERATE --> OUTPUT[Generated Client]

    OUTPUT -. gitignored .-> GIT[Git]
```

---

# 17. Decision — Supabase Auth

Authentication is delegated to Supabase.

DocLens does not build:

```text
password hashing system
password reset infrastructure
session storage system
email verification infrastructure
```

The backend receives a user JWT and verifies it.

```mermaid
flowchart LR
    USER[User]

    USER --> SUPA[Supabase Auth]
    SUPA --> JWT[Access JWT]

    JWT --> API[DocLens API]

    API --> VERIFY[Verify with Supabase]
```

---

# 18. Decision — Tenant Identity Comes From Authentication

Never trust:

```text
ownerId from request body
ownerId from query
ownerId from route
```

Trust:

```text
verified user.id
```

```mermaid
flowchart TD
    JWT[Verified JWT]

    JWT --> USERID[user.id]

    USERID --> TENANT[TenantContext]

    TENANT --> QUERY["WHERE ownerId = tenant.ownerId"]
```

This is one of the strongest security rules in the project.

---

# 19. Decision — Infrastructure Adapters

External providers should be isolated.

Current example:

```text
Supabase
   ↓
auth.client.ts
   ↓
AuthService
```

Future:

```text
Gemini
   ↓
gemini adapter
   ↓
RAG service
```

Diagram:

```mermaid
flowchart LR
    APPLICATION[Application Logic]

    APPLICATION --> INTERFACE[Adapter Boundary]

    INTERFACE --> SUPA[Supabase]
    INTERFACE --> GEMINI[Gemini]
```

This prevents provider code from spreading across the application.

---

# 20. Decision — Pino Logging

Logs need to be machine-readable.

Choice:

```text
Pino structured JSON logging
```

Why?

Useful properties can include:

```text
requestId
method
path
statusCode
errorCode
environment
service
```

This is easier to search and aggregate than random text logs.

---

# 21. Decision — Request IDs

Every API request receives a unique ID.

```mermaid
flowchart LR
    REQUEST[Request]

    REQUEST --> ID[Request ID]

    ID --> LOGS[Logs]
    ID --> ERROR[Error Response]
    ID --> RESPONSE[Response Header]
```

This makes debugging one request much easier.

---

# 22. Decision — Central Error Handler

We want consistent errors.

```mermaid
flowchart TD
    ERROR[Error]

    ERROR --> TYPE{Known?}

    TYPE -->|Yes| SAFE[Expected API Error]
    TYPE -->|No| LOG[Log Internal Error]

    SAFE --> RESPONSE[Structured Response]
    LOG --> GENERIC[Generic 500]
```

Unexpected internal details must not be exposed to users.

---

# 23. Decision — OpenAPI + Swagger

Purpose:

```text
document HTTP API
```

It has nothing to do with OpenAI.

```mermaid
flowchart LR
    SPEC[OpenAPI Spec]

    SPEC --> JSON[openapi.json]
    SPEC --> DOCS[Swagger UI]
```

This helps developers inspect and test API endpoints.

---

# 24. Decision — Health and Readiness Are Separate

Liveness:

```text
Is the process alive?
```

Readiness:

```text
Can the process serve real traffic?
```

```mermaid
flowchart TD
    HEALTH[/health]
    READY[/ready]

    HEALTH --> PROCESS[API Process]

    READY --> PROCESS
    READY --> DB[(Database)]
```

---

# 25. Decision — Vitest + Supertest

Vitest handles tests.

Supertest sends HTTP requests directly to the Express app.

```mermaid
flowchart LR
    TEST[Vitest]

    TEST --> SUPER[Supertest]
    SUPER --> APP[Express App]

    APP --> RESPONSE[Response]

    RESPONSE --> ASSERT[Assertions]
```

This gives fast API tests without starting a separate HTTP server.

---

# 26. Future Decision — Private Supabase Storage

**Status: planned, not implemented yet.**

Documents will live in a private storage bucket.

Not:

```text
public URL anyone can open
```

Access must be controlled.

```mermaid
flowchart LR
    USER[Authenticated User]

    USER --> API[DocLens API]
    API --> AUTHZ[Authorize]
    AUTHZ --> STORAGE[Private Storage]
```

---

# 27. Future Decision — Direct Signed Upload

**Status: planned.**

Large PDFs should not pass through the Express server.

Preferred flow:

```mermaid
sequenceDiagram
    participant C as Browser
    participant API as DocLens API
    participant S as Private Storage

    C->>API: Request upload authorization
    API->>API: Authenticate + validate metadata
    API-->>C: Signed upload information

    C->>S: Upload PDF directly

    C->>API: Confirm upload
    API->>S: Verify object
    API-->>C: Start processing lifecycle
```

Benefits:

```text
lower backend memory use
avoids serverless body limits
faster upload path
storage remains private
```

---

# 28. Future Decision — Gemini

**Status: planned.**

DocLens will use Gemini instead of OpenAI.

Planned responsibilities:

```text
answer generation
embeddings
```

There is no OpenAI dependency required by the architecture.

---

# 29. Future Decision — Hybrid Retrieval

**Status: planned.**

Pure vector retrieval can miss exact text.

Pure keyword search can miss semantic meaning.

So DocLens plans to combine:

```text
pgvector semantic search
+
PostgreSQL full-text search
```

```mermaid
flowchart TD
    QUESTION[Question]

    QUESTION --> VECTOR[Vector Search]
    QUESTION --> TEXT[Full Text Search]

    VECTOR --> FUSION[Rank / Merge]
    TEXT --> FUSION

    FUSION --> EVIDENCE[Best Evidence]
```

---

# 30. Future Decision — Evidence First

**Status: planned.**

The answer pipeline should be:

```mermaid
flowchart LR
    QUESTION[Question]

    QUESTION --> SEARCH[Retrieve Evidence]

    SEARCH --> ENOUGH{Enough Evidence?}

    ENOUGH -->|No| ABSTAIN[Do Not Guess]

    ENOUGH -->|Yes| LLM[Gemini]

    LLM --> ANSWER[Answer + Citations]
```

The model should not answer first and search later.

---

# 31. Future Decision — PDF.js + Layout Metadata

**Status: planned.**

PDFs contain:

```text
paragraphs
page numbers
tables
headers
columns
units
```

Extraction should preserve useful structure where possible.

The system should not pretend all PDFs are simple text files.

---

# 32. Future Decision — No LangChain

**Status: locked unless evidence changes.**

For this assignment, the RAG flow is understandable enough to build directly.

Expected flow:

```text
extract
↓
chunk
↓
embed
↓
retrieve
↓
rank
↓
build prompt
↓
Gemini
↓
validate
↓
cite
```

Using a large orchestration framework would hide important logic that we need to control.

---

# 33. Future Decision — No Separate Vector Database

Already explained by:

```text
PostgreSQL + pgvector
```

A service such as Pinecone would introduce:

```text
another system
another network hop
another permission boundary
another deployment dependency
possible cost
```

without a current need.

---

# 34. Future Decision — No Redis Yet

There is currently no proven caching or queue requirement that needs Redis.

Rule:

> Add infrastructure because a measured problem exists, not because production systems often use it.

---

# 35. Future Decision — No Kafka

DocLens does not currently have an event-streaming problem.

Kafka would be extreme over-engineering for this scope.

---

# 36. Future Decision — No Kubernetes

Expected deployment size:

```text
Next.js application
Express API
managed PostgreSQL
managed Storage
Gemini API
```

Kubernetes would increase operational complexity without clear value.

---

# 37. Complexity Filter

Every new technology should pass this question:

```mermaid
flowchart TD
    IDEA[New Technology]

    IDEA --> PROBLEM{Does it solve a real current problem?}

    PROBLEM -->|No| REJECT[Do Not Add]
    PROBLEM -->|Yes| SIMPLE{Is there a simpler solution?}

    SIMPLE -->|Yes| USESIMPLE[Use Simpler Solution]
    SIMPLE -->|No| ADD[Add Technology]
```

---

# 38. Overall Architecture Philosophy

The project follows four ideas:

```text
1. Security before convenience
2. Evidence before AI answers
3. Clear boundaries before abstractions
4. Simplicity before infrastructure
```

Visual:

```mermaid
flowchart TD
    SECURITY[Security]

    SECURITY --> TENANT[Tenant Isolation]

    EVIDENCE[Evidence]
    EVIDENCE --> CITATIONS[Grounded Answers]

    BOUNDARIES[Clear Boundaries]
    BOUNDARIES --> TESTABILITY[Testability]

    SIMPLE[Simplicity]
    SIMPLE --> MAINTAIN[Maintainability]
```

---

# 39. Decision Timeline

```mermaid
gitGraph
    commit id: "Monorepo"
    commit id: "Database"
    commit id: "API Foundation"
    commit id: "Authentication"

    branch next
    checkout next
    commit id: "Document Lifecycle"
    commit id: "Chat"
    commit id: "RAG"
```

The commits after Authentication are future milestones, not completed work.

---

# 40. One-Screen Architecture Summary

```mermaid
flowchart TD
    USER[User]

    USER --> WEB[Next.js]

    WEB --> API[Express API]

    API --> AUTH[Auth Middleware]

    AUTH --> TENANT[TenantContext]

    TENANT --> SERVICES[Feature Services]

    SERVICES --> REPOS[Repositories]

    REPOS --> PRISMA[Prisma]

    PRISMA --> DB[(PostgreSQL + pgvector)]

    SERVICES -. future .-> STORAGE[Supabase Private Storage]
    SERVICES -. future .-> GEMINI[Gemini]

    API --> CONTRACTS[Shared Zod Contracts]

    WEB -. future .-> CONTRACTS
```

---

# 41. Final Mental Model

If a reviewer remembers only one thing:

> DocLens is intentionally a small modular system with strong security boundaries. PostgreSQL is the source of application and vector data, Supabase owns identity and private storage, Gemini will provide AI capabilities, and every private data path must begin with a verified tenant identity.

---

# End of Architecture Decisions