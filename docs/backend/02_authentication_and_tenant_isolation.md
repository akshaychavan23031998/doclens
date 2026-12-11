# 02 — Authentication and Tenant Isolation

> **DocLens Engineering Book — Backend Chapter 2**

This chapter explains how DocLens identifies a user and prevents one user from accessing another user's data.

Implementation commit:

```text
f976049
feat: add authentication and tenant isolation
```

---

# 1. The Main Security Problem

DocLens stores private documents.

Imagine:

```text
Akshay uploads Document A
John uploads Document B
```

The system must guarantee:

```text
Akshay → Document A ✅
Akshay → Document B ❌

John → Document B ✅
John → Document A ❌
```

This is called **tenant isolation**.

---

# 2. Core Security Rule

The most important rule is:

> The client never decides its trusted `ownerId`.

Bad design:

```mermaid
flowchart LR
    CLIENT[Client]

    CLIENT -->|"ownerId = John"| API[API]
    API --> DB[(Database)]
```

A malicious user could change:

```text
ownerId=akshay
```

to:

```text
ownerId=john
```

That is unsafe.

DocLens instead does:

```mermaid
flowchart LR
    CLIENT[Client]

    CLIENT --> JWT[Bearer JWT]
    JWT --> AUTH[Supabase Verification]

    AUTH --> UID[Verified user.id]
    UID --> TENANT["TenantContext ownerId = user.id"]

    TENANT --> DB[(Database)]
```

The identity comes from a verified token.

Not from:

```text
request body
query parameter
URL parameter
custom client header
```

---

# 3. Authentication Components

Current authentication code:

```text
apps/api/src/
│
├── infrastructure/
│   └── supabase/
│       └── auth.client.ts
│
├── lib/
│   ├── tenant-context.ts
│   └── tenant-repository.ts
│
└── modules/
    └── auth/
        ├── auth.errors.ts
        ├── auth.middleware.ts
        ├── auth.routes.ts
        ├── auth.service.ts
        ├── auth.types.ts
        └── profile.repository.ts
```

Each file has one clear responsibility.

---

# 4. Complete Authentication Flow

```mermaid
sequenceDiagram
    actor U as User
    participant WEB as Client
    participant API as Express API
    participant MW as Auth Middleware
    participant SERVICE as Auth Service
    participant SUPA as Supabase Auth
    participant DB as PostgreSQL

    U->>WEB: Sign in
    WEB->>SUPA: Authenticate
    SUPA-->>WEB: Access JWT

    WEB->>API: Request + Bearer JWT

    API->>MW: Authenticate request
    MW->>SERVICE: authenticate(token)

    SERVICE->>SUPA: Verify token

    alt Token invalid
        SUPA-->>SERVICE: Invalid
        SERVICE-->>MW: AuthenticationError
        MW-->>WEB: 401 Unauthorized
    else Token valid
        SUPA-->>SERVICE: Verified user
        SERVICE->>DB: Upsert user profile
        DB-->>SERVICE: Done
        SERVICE-->>MW: Authenticated user

        MW->>MW: Create TenantContext

        MW-->>API: Continue request
        API-->>WEB: Protected response
    end
```

---

# 5. Authorization Header

Protected requests use:

```http
Authorization: Bearer <access-token>
```

Example structure:

```text
Authorization
      │
      ▼
Bearer eyJhbGciOi...
      │
      ▼
Authentication middleware
```

Only the bearer scheme is accepted.

---

# 6. Bearer Token Parsing

The middleware checks:

```mermaid
flowchart TD
    START[Authorization Header]

    START --> EXISTS{Exists?}

    EXISTS -->|No| U1[401 Unauthorized]
    EXISTS -->|Yes| SCHEME{Scheme = Bearer?}

    SCHEME -->|No| U2[401 Unauthorized]
    SCHEME -->|Yes| TOKEN{Exactly one token?}

    TOKEN -->|No| U3[401 Unauthorized]
    TOKEN -->|Yes| VERIFY[Verify Token]
```

Malformed values are rejected.

Examples:

```text
Basic abc             ❌
Bearer                ❌
Bearer abc extra      ❌
<missing header>      ❌
Bearer valid-token    ✅
```

---

# 7. Supabase Auth Adapter

Supabase-specific code is isolated in:

```text
infrastructure/supabase/auth.client.ts
```

Concept:

```mermaid
flowchart LR
    SERVICE[Auth Service]

    SERVICE --> ADAPTER[Supabase Auth Adapter]
    ADAPTER --> SUPA[Supabase Auth]
```

Why isolate it?

Because application code should not spread provider-specific logic everywhere.

Bad:

```text
route → Supabase SDK
document service → Supabase SDK
chat service → Supabase SDK
upload service → Supabase SDK
```

Better:

```text
application logic
      ↓
infrastructure adapter
      ↓
Supabase
```

---

# 8. Token Verification

The adapter calls Supabase Auth using the user's access token.

Result:

```mermaid
flowchart TD
    TOKEN[Access Token]

    TOKEN --> SUPA[Supabase Auth]

    SUPA --> VALID{Valid?}

    VALID -->|No| ERROR[AuthenticationError]

    VALID -->|Yes| USER["AuthenticatedUser
id
email"]
```

The trusted identity is:

```text
user.id
```

This UUID becomes the security boundary for DocLens.

---

# 9. Authentication Service

The Auth Service performs two jobs:

```mermaid
flowchart LR
    TOKEN[Access Token]

    TOKEN --> VERIFY[Verify Identity]
    VERIFY --> USER[Authenticated User]

    USER --> SYNC[Sync User Profile]
    SYNC --> RESULT[Return User]
```

This keeps middleware thin.

Middleware handles HTTP concerns.

Service handles authentication workflow.

---

# 10. User Profile Synchronization

After authentication succeeds, DocLens synchronizes a local `UserProfile`.

```mermaid
flowchart TD
    SUPA["Supabase user
id + email"]

    SUPA --> UPSERT[Prisma Upsert]

    UPSERT --> EXISTS{Profile Exists?}

    EXISTS -->|No| CREATE[Create UserProfile]
    EXISTS -->|Yes| UPDATE[Update Email]

    CREATE --> DB[(user_profiles)]
    UPDATE --> DB
```

The local profile uses the same UUID as Supabase:

```text
Supabase user.id
      =
user_profiles.id
```

---

# 11. Why Keep UserProfile Locally?

Supabase handles authentication.

PostgreSQL handles application relationships.

We need relationships like:

```mermaid
erDiagram
    UserProfile ||--o{ Document : owns
    UserProfile ||--o{ Conversation : owns
```

So the authenticated Supabase identity gets a corresponding application profile.

---

# 12. TenantContext

After authentication, middleware creates:

```text
TenantContext
```

Current structure:

```ts
{
  ownerId: user.id
}
```

Visual flow:

```mermaid
flowchart LR
    VERIFIED[Verified Supabase User]

    VERIFIED --> ID[user.id]

    ID --> TENANT["TenantContext
ownerId = user.id"]

    TENANT --> SERVICE[Service]
    SERVICE --> REPO[Repository]
```

This object represents:

> Which tenant is this request allowed to access?

---

# 13. Tenant Repository Pattern

The helper:

```text
tenantWhere()
```

creates:

```ts
{
  ownerId: tenant.ownerId
}
```

Future repository example:

```text
find Document
WHERE
    document.id = requestedDocumentId
AND
    ownerId = authenticatedTenant.ownerId
```

Visual:

```mermaid
flowchart TD
    REQUEST["GET document X"]

    REQUEST --> TENANT["Tenant ownerId = User A"]

    TENANT --> QUERY["WHERE
id = X
AND
ownerId = User A"]

    QUERY --> DB[(Documents)]

    DB --> RESULT{Matching row?}

    RESULT -->|Yes| ALLOW[Return Document]
    RESULT -->|No| DENY[Do Not Return Document]
```

---

# 14. Why `id` Alone Is Unsafe

Unsafe query:

```text
WHERE document.id = documentId
```

Why?

Because the document ID may belong to someone else.

Safe query:

```text
WHERE
document.id = documentId
AND
document.ownerId = authenticatedUser.id
```

Diagram:

```mermaid
flowchart LR
    ID[Document ID]

    ID --> UNSAFE["WHERE id = ?"]
    UNSAFE --> RISK[Cross-Tenant Risk]

    ID --> SAFE["WHERE id = ?
AND ownerId = tenant.ownerId"]

    SAFE --> ISOLATED[Tenant Isolated]
```

---

# 15. Example Attack

Imagine:

```text
Akshay's user ID:
AAA

John's document ID:
DOC-123
```

Akshay manually tries:

```http
GET /documents/DOC-123
```

Safe repository logic will effectively ask:

```text
Find document where:

id = DOC-123
AND
ownerId = AAA
```

John's document has:

```text
ownerId = BBB
```

Result:

```text
No match
```

Diagram:

```mermaid
flowchart TD
    ATTACKER["User AAA requests DOC-123"]

    ATTACKER --> QUERY["id = DOC-123
ownerId = AAA"]

    QUERY --> ROW["DOC-123
ownerId = BBB"]

    ROW --> MATCH{AAA = BBB?}

    MATCH -->|No| BLOCK[Access Blocked]
```

---

# 16. Trust Boundary

This is the most important diagram in this chapter.

```mermaid
flowchart LR
    subgraph UNTRUSTED["Untrusted"]
        BODY[Request Body]
        QUERY[Query Params]
        PARAMS[URL Params]
        HEADERS[Other Headers]
    end

    JWT[Bearer JWT]

    JWT --> VERIFY[Supabase Verification]

    VERIFY --> TRUSTED["Trusted user.id"]

    TRUSTED --> TENANT["TenantContext"]

    UNTRUSTED -. cannot create trusted ownerId .-> TENANT
```

Anything coming directly from the client is untrusted until validated.

The trusted tenant identity comes only from verified authentication.

---

# 17. Protected Route

Current protected endpoint:

```text
GET /api/v1/auth/me
```

Flow:

```mermaid
flowchart LR
    REQUEST[GET /api/v1/auth/me]

    REQUEST --> AUTH[Auth Middleware]

    AUTH --> VALID{Authenticated?}

    VALID -->|No| E401[401]
    VALID -->|Yes| USER[Return User]
```

Example response structure:

```json
{
  "data": {
    "id": "user-uuid",
    "email": "user@example.com"
  }
}
```

---

# 18. Authentication Middleware

Middleware performs:

```mermaid
flowchart TD
    REQUEST[Incoming Request]

    REQUEST --> TOKEN[Extract Bearer Token]

    TOKEN --> CHECK{Token Exists?}

    CHECK -->|No| E1[401 Unauthorized]

    CHECK -->|Yes| SERVICE[AuthService.authenticate]

    SERVICE --> VERIFY[Verify Supabase Token]

    VERIFY --> VALID{Valid?}

    VALID -->|No| E2[401 Unauthorized]

    VALID -->|Yes| PROFILE[Sync Profile]

    PROFILE --> CONTEXT[Create TenantContext]

    CONTEXT --> LOCALS["res.locals.authUser
res.locals.tenant"]

    LOCALS --> NEXT[next]
```

---

# 19. Why Store Auth Data in `res.locals`?

The authenticated identity only needs to live for one request.

```text
Request starts
     ↓
Auth middleware
     ↓
res.locals.authUser
res.locals.tenant
     ↓
Route / Service
     ↓
Response
     ↓
Request ends
```

It is not global state.

Two requests cannot accidentally share their tenant context.

---

# 20. Failure Flow

Missing or bad credentials:

```mermaid
sequenceDiagram
    participant C as Client
    participant API as API
    participant MW as Auth Middleware
    participant EH as Error Handler

    C->>API: Protected request
    API->>MW: Authenticate

    alt Missing token
        MW->>EH: AppError 401
    else Invalid token
        MW->>EH: AppError 401
    end

    EH-->>C: Structured 401 response
```

---

# 21. Error Response

Authentication failures return a structured API error.

Concept:

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "...",
    "requestId": "..."
  }
}
```

The request ID connects the response to server logs.

---

# 22. Authentication Tests

Current auth tests cover four important cases.

```mermaid
flowchart TD
    TESTS[Authentication Tests]

    TESTS --> T1[No Token]
    TESTS --> T2[Invalid Token]
    TESTS --> T3[Valid User]
    TESTS --> T4[Malformed Header]

    T1 --> R1[401]
    T2 --> R2[401]
    T3 --> R3["200 + TenantContext"]
    T4 --> R4[401]
```

Current total backend tests at this checkpoint:

```text
8 tests
2 test files
8 passed
```

---

# 23. Valid User Test

For a valid test user:

```text
id:
1dd1e323-4dca-4bb3-8f49-f816d7336ff7

email:
user@example.com
```

Expected tenant:

```json
{
  "ownerId": "1dd1e323-4dca-4bb3-8f49-f816d7336ff7"
}
```

This proves:

```text
verified user.id
      ↓
TenantContext.ownerId
```

---

# 24. Testable Dependency Design

The Auth Service receives small dependencies:

```text
verifyAccessToken()
syncProfile()
```

Diagram:

```mermaid
flowchart TD
    AUTH[AuthService]

    AUTH --> VERIFY[verifyAccessToken]
    AUTH --> SYNC[syncProfile]

    VERIFY --> REAL1[Real Supabase Adapter]
    VERIFY -. tests .-> FAKE1[Mock]

    SYNC --> REAL2[Real Prisma Repository]
    SYNC -. tests .-> FAKE2[Mock]
```

This allows fast tests without calling real Supabase.

We did **not** add a large dependency-injection framework.

---

# 25. Environment Configuration

Authentication uses:

```text
SUPABASE_URL
SUPABASE_PUBLISHABLE_KEY
```

Development tests do not require real Supabase credentials.

Production configuration requires them.

Flow:

```mermaid
flowchart TD
    START[API Startup]

    START --> ENV[Validate Environment]

    ENV --> MODE{Production?}

    MODE -->|No| DEV[Supabase values may be absent]
    MODE -->|Yes| REQUIRED[Supabase values required]

    REQUIRED --> OK{Present?}

    OK -->|No| FAIL[Fail Startup]
    OK -->|Yes| RUN[Run API]
```

---

# 26. Public Key vs User Token

These are different things.

```text
SUPABASE_PUBLISHABLE_KEY
```

identifies/configures access to the Supabase project.

The user's:

```text
Bearer access token
```

represents the authenticated user session.

Diagram:

```mermaid
flowchart LR
    CONFIG[Supabase Publishable Key]
    USERJWT[User Access JWT]

    CONFIG --> CLIENT[Supabase Client]
    USERJWT --> CLIENT

    CLIENT --> AUTH[Supabase Auth]

    AUTH --> VERIFIED[Verified User]
```

---

# 27. Current Authentication Boundary

```mermaid
flowchart TD
    INTERNET[Internet]

    INTERNET --> API[DocLens API]

    API --> PUBLIC[Public Routes]
    API --> PROTECTED[Protected Routes]

    PROTECTED --> AUTH[Auth Middleware]

    AUTH --> SUPA[Supabase Verification]

    SUPA --> TENANT[TenantContext]

    TENANT --> APP[Application Logic]

    APP --> DB[(Tenant-Scoped Data)]
```

---

# 28. What Authentication Does Not Do Yet

The current implementation does **not yet** include:

```text
Frontend login page
Frontend session handling
Real hosted Supabase smoke test
Document repository authorization
Conversation repository authorization
Storage authorization
Deletion authorization
RAG tenant filtering
```

Those will reuse the tenant foundation created here.

---

# 29. Future Document Query

Future document code should follow:

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Auth Middleware
    participant S as Document Service
    participant R as Document Repository
    participant DB as PostgreSQL

    C->>A: Request + JWT
    A->>A: Create TenantContext
    A->>S: tenant + document request
    S->>R: tenant + documentId
    R->>DB: WHERE id=? AND ownerId=tenant.ownerId

    alt Owned by user
        DB-->>R: Document
        R-->>S: Document
        S-->>C: Success
    else Not owned
        DB-->>R: No row
        R-->>S: Not found
        S-->>C: Not exposed
    end
```

---

# 30. Future RAG Isolation

Tenant isolation must eventually continue all the way into retrieval.

Never:

```text
Search all embeddings
then filter results later
```

Instead:

```mermaid
flowchart TD
    QUESTION[User Question]

    QUESTION --> TENANT[TenantContext]
    TENANT --> RETRIEVAL[Retrieval Query]

    RETRIEVAL --> FILTER["Filter by
owner
active version"]

    FILTER --> VECTOR[Vector Search]
    FILTER --> FTS[Text Search]

    VECTOR --> EVIDENCE[User-Owned Evidence Only]
    FTS --> EVIDENCE
```

This is critical.

Cross-tenant chunks must never enter the model context.

---

# 31. Authentication Security In One Diagram

```mermaid
flowchart TD
    USER[User]

    USER --> JWT[Supabase JWT]

    JWT --> VERIFY[Verify]

    VERIFY -->|Invalid| BLOCK[401]

    VERIFY -->|Valid| UID[Trusted user.id]

    UID --> PROFILE[Local UserProfile]
    UID --> TENANT[TenantContext]

    TENANT --> REPO[Repository]

    REPO --> QUERY["WHERE ownerId = tenant.ownerId"]

    QUERY --> DB[(PostgreSQL)]

    DB --> PRIVATE[Only User-Owned Data]
```

---

# 32. Commit

This complete security foundation was added in:

```text
f9760492c5774dc40a06c5a93b841ccc6a55c416

feat: add authentication and tenant isolation
```

---

# 33. Mental Model

Remember authentication in five steps:

```text
1. Client sends Supabase access JWT
            ↓
2. Backend verifies JWT
            ↓
3. Verified user.id becomes trusted identity
            ↓
4. Backend creates TenantContext
            ↓
5. Every private query uses TenantContext
```

Or visually:

```mermaid
flowchart LR
    JWT --> VERIFY --> USERID --> TENANT --> PRIVATE_DATA
```

That is the privacy foundation of DocLens.

---

# End of Chapter

**Next backend chapter:** `03_document_lifecycle_and_storage.md`

That chapter should only be written after the document lifecycle code actually exists.