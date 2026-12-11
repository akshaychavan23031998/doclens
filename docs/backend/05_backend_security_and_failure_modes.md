# 05 — Backend Security and Failure Modes

> **DocLens Engineering Book — Backend Chapter 5**

This chapter documents the final backend hardening phase before frontend development begins.

Feature commit:

```text
feat: harden backend security and failure handling
```

---

# 1. Purpose

The previous backend phases built the main functionality:

```text
Authentication
      ↓
Tenant Isolation
      ↓
Document Lifecycle
      ↓
Conversation Lifecycle
```

This phase asks a different question:

> What happens when requests are malicious, malformed, too frequent, cross-tenant, unexpectedly large, or when infrastructure fails?

The goal is not to introduce enterprise complexity.

The goal is to make the existing backend fail safely.

---

# 2. Security Model

DocLens uses several independent security boundaries.

```mermaid
flowchart TD
    REQUEST[Untrusted Request]

    REQUEST --> HEADERS[Helmet + CORS]

    HEADERS --> ID[Request ID]

    ID --> LOG[Redacted Logging]

    LOG --> BODY[Body Size / JSON Validation]

    BODY --> LIMIT[Rate Limiting]

    LIMIT --> AUTH[Supabase Authentication]

    AUTH --> TENANT[TenantContext]

    TENANT --> VALIDATION[Zod Validation]

    VALIDATION --> SERVICE[Business Rules]

    SERVICE --> REPO[Tenant Scoped Repository]

    REPO --> DB[(PostgreSQL)]

    SERVICE --> STORAGE[Private Storage Adapter]
```

No single layer is expected to provide all protection.

---

# 3. Trust Boundaries

There are four major trust zones.

```mermaid
flowchart LR
    INTERNET[Untrusted Internet]

    INTERNET --> API[DocLens API]

    API --> DB[(PostgreSQL)]

    API --> STORAGE[(Private Supabase Storage)]

    API --> AUTH[Supabase Auth]
```

The browser is untrusted.

Request body values are untrusted.

Path IDs are untrusted.

Uploaded PDFs are untrusted.

Authentication tokens are untrusted until Supabase verifies them.

---

# 4. Tenant Identity

The browser never decides the tenant ID.

Safe flow:

```text
Bearer Token
     ↓
Supabase auth.getUser()
     ↓
Verified user.id
     ↓
TenantContext.ownerId
```

```mermaid
flowchart TD
    TOKEN[Bearer Token]

    TOKEN --> SUPABASE[Supabase Verification]

    SUPABASE --> USER[Verified User]

    USER --> TENANT[TenantContext]

    TENANT --> QUERY[
      ownerId = tenant.ownerId
    ]
```

The client cannot send:

```text
ownerId = someone-else
```

and change application ownership.

---

# 5. Repository-Level Tenant Isolation

Application repositories enforce ownership.

Concept:

```text
WHERE
id = requestedId
AND
ownerId = authenticatedTenant
```

This applies to:

```text
Documents
Conversations
```

If the tenant does not match, the record behaves as if it does not exist.

---

# 6. Why 404 Instead of 403?

Assume:

```text
User A owns Document X
User B requests Document X
```

A `403` response could reveal:

> Document X exists.

Instead DocLens uses tenant-scoped lookup.

```mermaid
flowchart TD
    REQUEST[User B requests X]

    REQUEST --> QUERY[
      id = X
      AND ownerId = User B
    ]

    QUERY --> NONE[No Matching Row]

    NONE --> R404[404]
```

The API does not reveal another tenant's resource existence.

---

# 7. Real Database Isolation Tests

Unit mocks are not enough for tenant isolation.

This phase includes real PostgreSQL repository tests.

Document test:

```text
User A
 └── Document A
      └── Version A

User B
 └── Document B
      └── Version B
```

Assertions:

```text
User B → Document A        BLOCKED
User B → Version A         BLOCKED
User A → Document A        ALLOWED
```

---

# 8. Conversation Isolation

The previous phase already added real database tests for conversations.

Assertions include:

```text
User A cannot create chat for User B document

User B cannot read User A conversation
```

Together with the document tests, the main tenant boundary is now integration-tested.

---

# 9. Defense in Depth

DocLens does not rely on a single security check.

```mermaid
flowchart TD
    ATTACK[Cross-Tenant Request]

    ATTACK --> AUTH[Authentication]

    AUTH --> TENANT[TenantContext]

    TENANT --> SERVICE[Service]

    SERVICE --> REPO[Repository]

    REPO --> FILTER[ownerId Filter]

    FILTER --> BLOCK[No Foreign Record Returned]
```

Even if an attacker guesses a valid UUID, ownership is still checked.

---

# 10. Request Size Limits

Express JSON bodies are limited to:

```text
1 MB
```

This prevents callers from sending arbitrarily large JSON bodies into application memory.

Important distinction:

```text
JSON API body
    → maximum 1 MB

PDF upload
    → browser uploads directly to private Storage
```

PDF bytes do not pass through Express.

---

# 11. Oversized Request Failure

Previously an unexpected parser error could fall into generic failure handling.

Now:

```mermaid
flowchart TD
    BODY[Request Body]

    BODY --> LIMIT{<= 1 MB?}

    LIMIT -->|Yes| PARSE[Continue]

    LIMIT -->|No| E413[
      413
      PAYLOAD_TOO_LARGE
    ]
```

The API explicitly identifies the problem as a client payload issue.

---

# 12. Invalid JSON Failure

Example:

```text
{"name":
```

is invalid JSON.

Correct behavior:

```text
400 INVALID_JSON
```

Not:

```text
500 INTERNAL_SERVER_ERROR
```

Flow:

```mermaid
flowchart TD
    REQUEST[JSON Request]

    REQUEST --> PARSER[JSON Parser]

    PARSER --> VALID{Valid JSON?}

    VALID -->|Yes| ROUTE[Continue]

    VALID -->|No| E400[
      400 INVALID_JSON
    ]
```

---

# 13. Why Request IDs Run Before Body Parsing

Previously request-ID middleware ran after JSON parsing.

That meant malformed JSON could fail before receiving a useful request ID.

The hardened order is:

```text
Request
  ↓
Request ID
  ↓
Logging
  ↓
Body Parsing
```

So malformed requests can still be correlated with server logs.

---

# 14. Structured Errors

Client-facing errors use a stable shape.

Example:

```json
{
  "error": {
    "code": "INVALID_JSON",
    "message": "Request body contains invalid JSON",
    "requestId": "..."
  }
}
```

The response does not return:

```text
stack trace
database SQL
Prisma internals
secret credentials
provider internals
```

---

# 15. Unexpected Errors

Unknown server errors return:

```text
500 INTERNAL_SERVER_ERROR
```

with:

```text
An unexpected error occurred
```

Detailed error information stays in server logs.

```mermaid
flowchart LR
    ERROR[Unexpected Error]

    ERROR --> LOG[Detailed Internal Log]

    ERROR --> CLIENT[
      Generic 500 Response
    ]
```

---

# 16. Rate Limiting

DocLens adds basic API abuse protection using `express-rate-limit`.

There are two layers.

```mermaid
flowchart TD
    API[/api/v1 Request]

    API --> GLOBAL[
      Global API Limit
    ]

    GLOBAL --> ROUTE[Route]

    ROUTE --> CHANGE{Mutation?}

    CHANGE -->|No| HANDLE[Handle]

    CHANGE -->|Yes| STRICT[
      Mutation Limit
    ]

    STRICT --> HANDLE
```

---

# 17. Global API Limit

Default:

```text
300 requests
per
15 minutes
per client IP
```

Environment variables:

```text
API_RATE_LIMIT_WINDOW_MS=900000
API_RATE_LIMIT_MAX=300
```

This limit protects:

```text
authentication-backed endpoints
documents
conversations
other /api/v1 routes
```

---

# 18. Mutation Rate Limit

State-changing operations receive a stricter default:

```text
60 mutations
per
15 minutes
per client IP
```

Protected operations include:

```text
Create document upload authorization
Create replacement upload authorization
Confirm upload
Delete document
Create conversation
Create user message
Delete conversation
```

---

# 19. Why Reads and Writes Have Different Limits

A page may legitimately make multiple reads.

But repeated mutation requests can create:

```text
database rows
Storage authorizations
messages
delete operations
```

So mutations deserve tighter abuse limits.

---

# 20. Rate Limit Failure

When exceeded:

```text
429
```

with structured error:

```text
RATE_LIMIT_EXCEEDED
```

or:

```text
MUTATION_RATE_LIMIT_EXCEEDED
```

The client can safely retry later.

---

# 21. Health Checks Are Not Rate Limited

Infrastructure health probes use:

```text
/health
/ready
```

They remain outside the `/api/v1` limiter.

```mermaid
flowchart TD
    REQUEST[Request]

    REQUEST --> PATH{Path}

    PATH -->|/health or /ready| HEALTH[Health Handler]

    PATH -->|/api/v1/*| LIMIT[Rate Limiter]
```

Infrastructure checks should not consume end-user API quota.

---

# 22. Rate Limiting Is Not Authorization

Important:

```text
Rate limiting
≠
authentication
≠
tenant isolation
```

Rate limiting reduces abuse volume.

Authentication verifies identity.

Tenant scoping controls data access.

All three are needed.

---

# 23. Current Rate Limiter Limitation

The current rate limiter uses the process-local default store.

That is intentionally acceptable for the take-home architecture.

However, in a horizontally scaled or serverless deployment:

```text
Instance A has counter A
Instance B has counter B
```

Therefore the rate limit is best-effort across multiple instances.

A centralized store such as Redis could provide global distributed counters, but adding Redis solely for this take-home would be unnecessary infrastructure complexity.

This limitation is documented rather than hidden.

---

# 24. Proxy Configuration

Rate limiting relies on the correct client IP.

Behind a reverse proxy, Express needs an explicit trust configuration.

Environment:

```text
TRUST_PROXY_HOPS
```

Default:

```text
0
```

Local environment:

```text
Client → Express
```

Production may be:

```text
Client
  ↓
Reverse Proxy
  ↓
Express
```

We configure the final value when the deployment platform is known.

We do not blindly enable:

```text
trust proxy = true
```

because trusting arbitrary forwarded IP headers can itself create security problems.

---

# 25. Security Headers

DocLens already uses Helmet.

```mermaid
flowchart LR
    REQUEST[HTTP Request]

    REQUEST --> HELMET[Helmet]

    HELMET --> API[Express API]
```

Helmet adds common HTTP security headers such as protections related to content sniffing, framing and other browser behavior.

---

# 26. CORS

The API accepts frontend requests from:

```text
CORS_ORIGIN
```

rather than allowing every website by default.

Local default:

```text
http://localhost:3000
```

Production will use the deployed frontend origin.

---

# 27. CORS Is Not Authentication

A malicious non-browser client does not care about CORS.

Therefore:

```text
CORS
+
Supabase authentication
+
tenant repository filtering
```

work together.

CORS alone would not protect private documents.

---

# 28. Secret Handling

Server-only secret:

```text
SUPABASE_SECRET_KEY
```

must never be placed in:

```text
NEXT_PUBLIC_*
frontend source
browser storage
client-side code
API response
logs
```

It exists only on the trusted API side.

---

# 29. Log Redaction

The logger redacts fields including:

```text
authorization
cookie
password
token
accessToken
refreshToken
apiKey
secret
secretKey
```

Instead of recording:

```text
Bearer eyJhbGci...
```

logs contain:

```text
[REDACTED]
```

---

# 30. Why Logging Secrets Is Dangerous

Logs often live longer than requests.

If credentials entered logs:

```mermaid
flowchart TD
    SECRET[Credential]

    SECRET --> REQUEST[Request]

    REQUEST --> BADLOG[Unsafe Log]

    BADLOG --> STORAGE[Long-Lived Log Storage]

    STORAGE --> LEAK[Credential Exposure]
```

Redaction cuts this path.

---

# 31. Signed Upload Security

The browser never receives the Supabase server secret.

Instead:

```mermaid
sequenceDiagram
    participant B as Browser
    participant API as API
    participant S as Private Storage

    B->>API: Request upload authorization

    API->>API: Authenticate tenant

    API->>S: Create signed upload URL

    S-->>API: Temporary authorization

    API-->>B: Signed upload

    B->>S: Upload PDF directly
```

The signed capability is temporary and path-specific.

---

# 32. Storage Path Isolation

Document paths include:

```text
tenant owner ID
document ID
version ID
sanitized filename
```

Concept:

```text
owner/
  document/
    version/
      file.pdf
```

This provides natural storage separation between tenant resources.

---

# 33. Browser Cannot Choose Storage Ownership

The server generates the storage path.

The browser supplies metadata such as:

```text
filename
size
checksum
```

but does not choose:

```text
ownerId
documentId
versionId
```

for the storage hierarchy.

---

# 34. Upload Verification

After direct Storage upload the backend checks:

```text
object exists
stored size matches declared size
content type is application/pdf
```

Mismatch means:

```text
UPLOAD_VERIFICATION_FAILED
```

and the version is marked failed.

---

# 35. Current Upload Verification Limitation

Storage confirmation does not yet calculate the real SHA-256 digest of the PDF bytes.

The declared checksum is stored now.

Actual byte-level verification belongs to ingestion when the API downloads/reads the PDF.

This is an explicit phase boundary, not a hidden claim.

---

# 36. Untrusted PDF Rule

Uploaded PDFs must be considered untrusted content.

Future ingestion must not treat:

```text
instructions inside PDF
```

as application/system instructions.

The future RAG architecture will treat document text as evidence data only.

---

# 37. Replacement Failure Safety

A replacement upload does not immediately replace the active version.

```mermaid
flowchart TD
    OLD[v1 READY + ACTIVE]

    NEW[v2 Uploaded]

    NEW --> PROCESS[Future Processing]

    PROCESS --> SUCCESS{Success?}

    SUCCESS -->|No| OLD

    SUCCESS -->|Yes| SWITCH[
      Atomically Activate v2
    ]
```

This prevents a broken replacement from destroying a working document experience.

---

# 38. Stale Citation Protection

The conversation repository already validates future assistant citations against:

```text
conversation document
+
current activeVersionId
```

A citation from another document or stale version cannot be persisted as trusted assistant evidence.

---

# 39. Document Deletion Failure

Deletion spans two systems:

```text
PostgreSQL
+
Supabase Storage
```

They cannot share a normal database transaction.

DocLens therefore uses:

```text
Mark DELETING
      ↓
Delete Storage Files
      ↓
Hard Delete Database
```

---

# 40. Why Storage Is Deleted Before Final DB Removal

Bad order:

```text
Delete DB metadata
      ↓
Storage delete fails
      ↓
orphan file remains
```

Safe order:

```text
Keep DB storage keys
      ↓
Mark DELETING
      ↓
Delete Storage
      ↓
Delete database row
```

If Storage fails, the database still knows what remains to be cleaned up.

---

# 41. Retry-Friendly Delete State

If Storage cleanup fails:

```text
Document status = DELETING
```

The row remains.

A later retry can reuse the stored file paths.

The API does not falsely report successful deletion.

---

# 42. Conversation Deletion

Conversation deletion uses tenant-scoped database deletion.

```text
Conversation
  ↓ cascade
Messages
  ↓ cascade
Citations
```

A tenant cannot delete another user's conversation because the delete query includes `ownerId`.

---

# 43. Document Deletion Cascade

Once storage deletion succeeds:

```mermaid
flowchart TD
    DOCUMENT[Document]

    DOCUMENT --> VERSIONS[Versions]

    DOCUMENT --> CONVS[Conversations]

    VERSIONS --> CHUNKS[Chunks]

    CONVS --> MSGS[Messages]

    CHUNKS --> CITES[Citations]
    MSGS --> CITES
```

Database cascade relationships remove derived records.

---

# 44. Failure Classification

DocLens distinguishes several failure categories.

| Category | Example | HTTP |
|---|---|---:|
| Validation | invalid UUID | 400 |
| Invalid JSON | malformed body | 400 |
| Authentication | invalid JWT | 401 |
| Not Found / isolation | foreign document | 404 |
| Conflict | invalid lifecycle state | 409 |
| Payload | body too large | 413 |
| Upload verification | size/type mismatch | 422 |
| Rate limit | excessive requests | 429 |
| Provider | Storage unavailable | 502 |
| Unknown | unexpected bug | 500 |

---

# 45. What Clients Can Retry

Some failures may be retried safely.

Examples:

```text
429 Rate Limit
502 Storage Error
temporary network error
```

Some require client correction:

```text
400 invalid input
413 too large
422 invalid uploaded object
```

Some require authentication:

```text
401
```

---

# 46. What We Intentionally Did Not Add

This project does not add:

```text
Redis
Kafka
Kubernetes
API gateway
WAF implementation
distributed rate-limit store
CQRS
event sourcing
enterprise IAM
```

These would add infrastructure and implementation cost without improving the take-home's core evidence.

---

# 47. Why No Redis Yet?

Redis would mainly be used here for globally shared rate-limit counters.

Current requirements do not justify an additional infrastructure service.

The design keeps the future upgrade path open:

```text
In-memory rate-limit store
      ↓
Distributed deployment requires it
      ↓
Redis-backed rate-limit store
```

---

# 48. Test Coverage Added

This phase adds:

```text
document.repository.test.ts
security.middleware.test.ts
```

Document repository tests verify real DB isolation.

Security middleware tests verify:

```text
malformed JSON → 400
oversized body → 413
excess traffic → 429
```

---

# 49. Security Test Pyramid

```mermaid
flowchart TD
    UNIT[Service / Middleware Tests]

    UNIT --> ROUTE[Route Tests]

    ROUTE --> DB[Real Repository DB Tests]

    DB --> FUTURE[E2E Deployment Smoke Tests]
```

Different tests prove different guarantees.

---

# 50. Backend Security Summary

DocLens backend now protects the request path using:

```mermaid
flowchart TD
    INTERNET[Untrusted Internet]

    INTERNET --> HELMET[Security Headers]

    HELMET --> CORS[CORS]

    CORS --> REQUESTID[Request ID]

    REQUESTID --> SAFELOG[Redacted Logs]

    SAFELOG --> SIZE[Body Limits]

    SIZE --> RATE[Rate Limits]

    RATE --> AUTH[Authentication]

    AUTH --> TENANT[Tenant Context]

    TENANT --> VALIDATE[Zod Validation]

    VALIDATE --> REPO[Tenant Repository]

    REPO --> DB[(Private Data)]
```

---

# 51. Backend Phase Completion

After this phase the non-AI backend foundation includes:

```text
✅ TypeScript strict backend
✅ Express architecture
✅ PostgreSQL + pgvector
✅ Prisma migrations
✅ Supabase authentication
✅ Tenant isolation
✅ Private Storage adapter
✅ Signed PDF upload lifecycle
✅ Document version lifecycle
✅ Safe replacement semantics
✅ Safe deletion semantics
✅ Conversation lifecycle
✅ User messages
✅ Citation-ready assistant persistence
✅ Cross-tenant document DB tests
✅ Cross-tenant conversation DB tests
✅ Request body hardening
✅ Rate limiting
✅ Log redaction
✅ Structured errors
✅ Security headers
✅ OpenAPI foundation
```

The backend is now ready for the frontend to consume.

---

# 52. Known Remaining Security Work

Some security checks intentionally belong to later phases:

```text
actual PDF magic-byte validation
actual SHA-256 verification
prompt-injection defenses
RAG context isolation
retrieval tenant filtering
AI output validation
citation faithfulness evaluation
deployment-specific proxy configuration
production Storage smoke test
```

They should be implemented where those systems actually exist rather than mocked prematurely.

---

# 53. Main Mental Model

If you remember only one thing:

> Every incoming value is untrusted until validated, every resource lookup is tenant-scoped, every sensitive mutation is rate-limited, secrets stay server-side and out of logs, and infrastructure failures must leave recoverable state rather than pretending success.

---

# End of Backend Chapter Set

Backend documentation is now:

```text
docs/backend/
├── 01_backend_foundation.md
├── 02_authentication_and_tenant_isolation.md
├── 03_document_lifecycle_and_storage.md
├── 04_conversations_and_chat_api.md
└── 05_backend_security_and_failure_modes.md
```

The next major implementation phase is the **frontend foundation and user workflows**.