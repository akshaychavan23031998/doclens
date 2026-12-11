# 03 — Document Lifecycle and Private Storage

> **DocLens Engineering Book — Backend Chapter 3**

This chapter explains how DocLens creates documents, uploads PDFs privately, creates replacement versions, verifies uploads, lists documents, and deletes documents safely.

Feature commit:

```text
feat: add document upload and lifecycle APIs
```

> **Implementation checkpoint**
>
> The document lifecycle code and tests are implemented.
> At the current checkpoint, all **16 backend tests pass**.
> Final TypeScript validation and the real Supabase Storage smoke test are completed as part of this same feature phase before the feature commit.

---

# 1. What Are We Building?

Before this phase, DocLens could:

```text
Authenticate a user
        ↓
Know the trusted user ID
        ↓
Create TenantContext
```

But users still could not upload documents.

This phase adds:

```mermaid
flowchart TD
    USER[Authenticated User]

    USER --> CREATE[Create Document]
    CREATE --> SIGN[Create Signed Upload]

    SIGN --> UPLOAD[Upload PDF Directly]
    UPLOAD --> VERIFY[Verify Uploaded File]

    VERIFY --> LIST[List Documents]
    VERIFY --> DETAIL[Get Document]

    DETAIL --> REPLACE[Create Replacement Version]
    DETAIL --> DELETE[Delete Document]
```

---

# 2. Main Goal

The main goal is simple:

> A user should be able to manage only their own private PDF documents.

The system must support:

```text
Create document
Upload PDF
Confirm upload
List documents
View document
Replace document
Delete document
```

while always keeping:

```text
User A data ≠ User B data
```

---

# 3. Complete Document Architecture

```mermaid
flowchart LR
    USER[User]

    USER --> WEB[Client]

    WEB -->|JWT| API[Express API]

    API --> AUTH[Auth Middleware]
    AUTH --> TENANT[TenantContext]

    TENANT --> ROUTES[Document Routes]
    ROUTES --> CONTROLLER[Document Controller]
    CONTROLLER --> SERVICE[Document Service]

    SERVICE --> REPO[Document Repository]
    REPO --> PRISMA[Prisma]
    PRISMA --> DB[(PostgreSQL)]

    SERVICE --> STORAGE[Supabase Storage Adapter]
    STORAGE --> BUCKET[(Private Documents Bucket)]
```

There are two different persistence systems:

```text
PostgreSQL
    → metadata and lifecycle

Supabase Storage
    → actual PDF bytes
```

---

# 4. Why PDFs Are Not Stored in PostgreSQL

PostgreSQL stores:

```text
document name
owner
version number
storage path
file size
checksum
status
timestamps
processing state
```

Supabase Storage stores:

```text
actual .pdf file
```

Architecture:

```mermaid
flowchart TD
    DOC[Document]

    DOC --> DBMETA[PostgreSQL Metadata]
    DOC --> FILE[Private PDF]

    DBMETA --> DB[(PostgreSQL)]
    FILE --> STORAGE[(Supabase Storage)]
```

This keeps large binary files away from the relational database.

---

# 5. Why PDFs Do Not Pass Through Express

A bad upload design would be:

```mermaid
flowchart LR
    BROWSER[Browser]

    BROWSER -->|25 MB PDF| API[Express API]
    API --> STORAGE[Storage]
```

Problems:

```text
API memory usage
serverless body limits
extra network transfer
slower API
larger attack surface
```

DocLens instead uses direct signed uploads.

```mermaid
flowchart LR
    BROWSER[Browser]

    BROWSER -->|1. Ask permission| API[API]
    API -->|2. Signed upload| BROWSER

    BROWSER -->|3. PDF bytes| STORAGE[Private Storage]

    BROWSER -->|4. Confirm| API
```

The Express API handles metadata.

The browser sends the actual PDF directly to Storage.

---

# 6. Main Upload Flow

```mermaid
sequenceDiagram
    actor U as User
    participant C as Client
    participant API as DocLens API
    participant DB as PostgreSQL
    participant S as Supabase Storage

    U->>C: Select PDF

    C->>API: POST upload request + JWT

    API->>API: Authenticate user
    API->>API: Validate metadata

    API->>DB: Create Document
    API->>DB: Create Version 1

    API->>S: Create signed upload URL

    S-->>API: Signed upload URL

    API-->>C: document + upload details

    C->>S: Upload PDF directly

    C->>API: Confirm upload

    API->>S: Read uploaded object metadata

    S-->>API: size + content type

    API->>API: Verify file

    API->>DB: Version → UPLOADED

    API-->>C: Upload confirmed
```

---

# 7. API Endpoints

The document module exposes:

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/v1/documents/upload-requests` | Create document and signed upload |
| `GET` | `/api/v1/documents` | List owned documents |
| `GET` | `/api/v1/documents/:documentId` | Get one owned document |
| `POST` | `/api/v1/documents/:documentId/versions/upload-requests` | Create replacement version |
| `POST` | `/api/v1/documents/:documentId/versions/:versionId/confirm-upload` | Verify completed upload |
| `DELETE` | `/api/v1/documents/:documentId` | Delete document |

Every route is protected.

```mermaid
flowchart LR
    REQUEST[Document Request]

    REQUEST --> AUTH[Auth Middleware]

    AUTH -->|Invalid| E401[401]
    AUTH -->|Valid| DOCUMENTS[Document Router]
```

---

# 8. Document Module Structure

```text
apps/api/src/modules/documents/
│
├── document.controller.ts
├── document.errors.ts
├── document.repository.ts
├── document.routes.ts
├── document.service.ts
└── document.types.ts
```

Infrastructure:

```text
apps/api/src/infrastructure/supabase/
└── storage.client.ts
```

Shared API contracts:

```text
packages/contracts/src/
└── documents.ts
```

Tests:

```text
apps/api/tests/
├── document.routes.test.ts
└── document.service.test.ts
```

---

# 9. Responsibility of Each Layer

```mermaid
flowchart TD
    ROUTE[Route]

    ROUTE --> CONTROLLER[Controller]
    CONTROLLER --> SERVICE[Service]
    SERVICE --> REPOSITORY[Repository]
    SERVICE --> STORAGE[Storage Adapter]

    REPOSITORY --> DB[(PostgreSQL)]
    STORAGE --> SUPA[(Supabase Storage)]
```

### Route

Defines URLs and HTTP methods.

### Controller

Handles:

```text
request
validation
HTTP status codes
error mapping
```

### Service

Handles:

```text
business rules
document lifecycle
storage coordination
replacement behavior
deletion order
```

### Repository

Handles:

```text
Prisma
transactions
tenant-scoped database queries
```

### Storage Adapter

Handles:

```text
Supabase Storage SDK
signed upload URLs
object metadata
object deletion
```

---

# 10. Shared DTO Validation

Document HTTP data is defined in:

```text
packages/contracts/src/documents.ts
```

Zod validates the request before business logic runs.

```mermaid
flowchart LR
    REQUEST[Request JSON]

    REQUEST --> ZOD[Zod Schema]

    ZOD -->|Invalid| BAD[400 Validation Error]

    ZOD -->|Valid| DTO[Typed DTO]

    DTO --> SERVICE[Document Service]
```

---

# 11. Upload Request

Initial upload metadata looks like:

```json
{
  "name": "Annual Report",
  "originalName": "annual-report.pdf",
  "mimeType": "application/pdf",
  "sizeBytes": 1500000,
  "checksumSha256": "64-character-sha256..."
}
```

The API validates every field.

---

# 12. PDF-Only Rule

Currently DocLens accepts:

```text
application/pdf
```

and requires the original filename to end with:

```text
.pdf
```

Rejected:

```text
notes.txt       ❌
image.png       ❌
report.docx     ❌
```

Accepted:

```text
annual-report.pdf ✅
```

---

# 13. File Size Limit

Current maximum:

```text
25 MB
```

Defined as:

```text
25 × 1024 × 1024 bytes
```

Flow:

```mermaid
flowchart TD
    FILE[File Metadata]

    FILE --> SIZE{Size <= 25 MB?}

    SIZE -->|No| REJECT[400]
    SIZE -->|Yes| PDF{PDF?}

    PDF -->|No| REJECT
    PDF -->|Yes| CONTINUE[Create Upload]
```

This prevents unexpectedly large uploads.

---

# 14. SHA-256 Checksum

Upload metadata also contains:

```text
checksumSha256
```

Format:

```text
64 hexadecimal characters
```

Example concept:

```text
PDF bytes
   ↓
SHA-256
   ↓
a3fc...64 characters
```

The checksum is stored with the document version.

It will later help with:

```text
integrity checks
duplicate detection possibilities
processing verification
debugging
```

The current Storage confirmation phase validates Storage metadata.

Full byte-level checksum verification can happen during document ingestion when the backend reads the PDF.

---

# 15. Document and DocumentVersion

These are deliberately separate.

```mermaid
flowchart TD
    DOC["Document
Annual Report"]

    DOC --> V1["Version 1
annual-report.pdf"]

    DOC --> V2["Version 2
annual-report-corrected.pdf"]

    DOC --> V3["Version 3
annual-report-final.pdf"]
```

Document represents the logical thing.

DocumentVersion represents one physical uploaded file.

---

# 16. Why Versioning Is Important

The assignment requires:

> A new version should replace an old version for answers.

A simple overwrite would be dangerous.

Bad:

```text
old.pdf
   ↓ overwrite immediately
new.pdf
```

If processing `new.pdf` fails:

```text
working old document is gone
```

DocLens instead keeps versions separately.

```mermaid
flowchart TD
    DOC[Document]

    DOC --> OLD[Version 1 READY]
    DOC --> NEW[Version 2 PENDING_UPLOAD]

    DOC -. activeVersionId .-> OLD
```

The old version remains active while the new version is prepared.

---

# 17. Initial Document Creation

When creating the first upload:

```mermaid
flowchart TD
    REQUEST[Upload Request]

    REQUEST --> DOCID[Generate Document UUID]
    REQUEST --> VERSIONID[Generate Version UUID]

    DOCID --> DOCUMENT[Create Document]
    VERSIONID --> VERSION[Create Version 1]

    DOCUMENT --> TX[Database Transaction]
    VERSION --> TX

    TX --> SIGN[Create Signed Upload]
```

Initial states:

```text
Document
PENDING_UPLOAD

DocumentVersion
PENDING_UPLOAD
```

---

# 18. Database Transaction

Creating the Document and Version happens in one transaction.

```mermaid
flowchart TD
    START[Transaction]

    START --> DOC[Create Document]

    DOC --> VERSION[Create Version]

    VERSION --> SUCCESS{Both successful?}

    SUCCESS -->|Yes| COMMIT[Commit]
    SUCCESS -->|No| ROLLBACK[Rollback]
```

This prevents:

```text
Document exists
but
Version does not exist
```

---

# 19. Storage Key Design

Each uploaded file receives a unique path.

Conceptually:

```text
ownerId/
    documentId/
        versionId/
            filename.pdf
```

Example:

```text
user-123/
    document-456/
        version-789/
            annual-report.pdf
```

Diagram:

```mermaid
flowchart TD
    OWNER[Owner UUID]

    OWNER --> DOCUMENT[Document UUID]

    DOCUMENT --> VERSION[Version UUID]

    VERSION --> FILE[Sanitized PDF Filename]
```

This path design provides strong natural separation.

---

# 20. Why UUIDs Are Used in Paths

We do not store files as:

```text
documents/report.pdf
```

because many users may upload:

```text
report.pdf
```

Instead:

```text
user UUID
+
document UUID
+
version UUID
+
filename
```

creates a globally unique path.

---

# 21. Filename Sanitization

The original filename can contain unsafe or strange characters.

Example:

```text
../../Annual Report (Final)!!.pdf
```

Storage filename sanitization removes problematic characters.

Conceptually:

```text
Annual_Report_Final_.pdf
```

The original filename is still stored as metadata.

The storage path does not need to exactly match the user's raw filename.

---

# 22. Signed Upload URL

The server asks Supabase Storage for temporary upload authorization.

```mermaid
sequenceDiagram
    participant API as DocLens API
    participant S as Supabase Storage

    API->>S: createSignedUploadUrl(storageKey)

    S-->>API: signedUrl + token
```

The response returned to the client contains:

```text
bucket
path
token
signedUrl
expiresInSeconds
```

Current expiry:

```text
7200 seconds
=
2 hours
```

---

# 23. Why Signed Uploads?

Without signed upload:

```text
Browser would need powerful Storage credentials
```

That is unsafe.

Signed upload gives temporary permission for one intended upload path.

```mermaid
flowchart TD
    SECRET[Server Secret Key]

    SECRET --> API[Backend Only]

    API --> TEMP[Temporary Signed Upload]

    TEMP --> BROWSER[Browser]

    BROWSER --> ONEPATH[Specific Storage Path]
```

The secret key never goes to the frontend.

---

# 24. Storage Security Boundary

Supabase Storage access using the secret key is privileged.

Therefore:

> Tenant authorization must happen before calling the Storage adapter.

Flow:

```mermaid
flowchart LR
    CLIENT[Client]

    CLIENT --> JWT[JWT]
    JWT --> AUTH[Verify User]

    AUTH --> TENANT[TenantContext]

    TENANT --> SERVICE[Document Service]

    SERVICE --> STORAGE[Privileged Storage Adapter]
```

Never:

```mermaid
flowchart LR
    CLIENT[Untrusted Client]
    CLIENT -. direct privileged request .-> SECRET[Secret Storage Client]
```

---

# 25. What Happens If Signed URL Creation Fails?

Imagine:

```text
database document created ✅
storage signed URL creation ❌
```

Leaving the database record would create useless garbage.

The service compensates:

```mermaid
flowchart TD
    DB[Create Document + Version]

    DB --> SIGN[Create Signed Upload]

    SIGN --> SUCCESS{Success?}

    SUCCESS -->|Yes| RETURN[Return Upload Details]

    SUCCESS -->|No| CLEANUP[Delete Initial DB Record]

    CLEANUP --> ERROR[Return Error]
```

This is a compensation pattern.

---

# 26. Upload Confirmation

Uploading directly to Storage is not enough.

The browser must call:

```text
POST
/api/v1/documents/:documentId/versions/:versionId/confirm-upload
```

Why?

Because the API needs to verify that the expected object really exists.

---

# 27. Upload Verification Flow

```mermaid
flowchart TD
    CONFIRM[Confirm Upload]

    CONFIRM --> LOOKUP[Find Tenant-Owned Version]

    LOOKUP --> STORAGE[Read Storage Metadata]

    STORAGE --> SIZE{Size Matches?}

    SIZE -->|No| FAILED[FAILED]

    SIZE -->|Yes| TYPE{Content Type PDF?}

    TYPE -->|No| FAILED

    TYPE -->|Yes| UPLOADED[UPLOADED]
```

---

# 28. File Size Verification

The user originally declares:

```text
sizeBytes = 1,500,000
```

After upload, the backend asks Storage:

```text
What is the actual stored file size?
```

Comparison:

```mermaid
flowchart LR
    EXPECTED[Declared Size]

    ACTUAL[Storage Size]

    EXPECTED --> COMPARE{Equal?}
    ACTUAL --> COMPARE

    COMPARE -->|Yes| PASS[Pass]
    COMPARE -->|No| FAIL[Fail Upload]
```

This catches incomplete or unexpected uploads.

---

# 29. Content-Type Verification

Expected:

```text
application/pdf
```

Storage metadata must also report:

```text
application/pdf
```

Otherwise:

```text
UPLOAD_VERIFICATION_FAILED
```

This is one safety layer.

Later PDF parsing will perform deeper validation of the actual file contents.

---

# 30. Why Metadata Validation Must Be Defensive

Storage SDK types allow some metadata fields to be absent.

So DocLens does not blindly assume:

```text
size always exists
```

Instead:

```mermaid
flowchart TD
    META[Storage Metadata]

    META --> SIZE{size is valid number?}

    SIZE -->|No| ERROR[Storage Metadata Error]

    SIZE -->|Yes| VERIFY[Continue Verification]
```

This is better than forcing TypeScript with:

```text
data.size!
```

because provider responses are external data and should be validated.

---

# 31. Initial Upload State Flow

```mermaid
stateDiagram-v2
    [*] --> PENDING_UPLOAD

    PENDING_UPLOAD --> UPLOADED: storage verification succeeds

    PENDING_UPLOAD --> FAILED: verification fails

    UPLOADED --> PROCESSING: future ingestion phase

    PROCESSING --> READY: future successful ingestion

    PROCESSING --> FAILED: future processing failure
```

The processing transitions are completed in the RAG phase.

---

# 32. Document Status vs Version Status

Both have status.

Why?

Because one logical document may contain several versions.

Example:

```text
Document:
READY

Version 1:
READY

Version 2:
PENDING_UPLOAD
```

This is valid.

Diagram:

```mermaid
flowchart TD
    DOC["Document
READY"]

    DOC --> V1["v1 READY
ACTIVE"]

    DOC --> V2["v2 PENDING_UPLOAD"]
```

The working document remains usable.

---

# 33. Replacement Flow

A user can upload a replacement using:

```text
POST
/api/v1/documents/:documentId/versions/upload-requests
```

Flow:

```mermaid
sequenceDiagram
    participant C as Client
    participant API as API
    participant DB as PostgreSQL
    participant S as Storage

    C->>API: Request replacement

    API->>DB: Verify document belongs to tenant

    API->>DB: Find latest version number

    DB-->>API: v1

    API->>DB: Create v2 PENDING_UPLOAD

    API->>S: Create signed upload

    S-->>API: Signed upload

    API-->>C: v2 upload information
```

---

# 34. Replacement Version Number

Version numbers increase sequentially.

```text
v1
v2
v3
v4
```

The repository finds the latest version:

```text
ORDER BY versionNumber DESC
```

then calculates:

```text
newVersion = previousVersion + 1
```

---

# 35. Critical Replacement Rule

Creating a replacement does **not** update:

```text
activeVersionId
```

Immediately switching would be unsafe.

Correct:

```mermaid
flowchart TD
    V1["v1 READY"]

    V1 --> ACTIVE["activeVersionId = v1"]

    NEW["Create v2"]

    NEW --> PENDING["v2 PENDING_UPLOAD"]

    PENDING -. does not change .-> ACTIVE
```

---

# 36. Future Replacement Activation

During the RAG ingestion phase:

```mermaid
stateDiagram-v2
    v1_READY --> v1_READY: v2 upload starts

    v1_READY --> v2_PROCESSING: v2 confirmed

    v2_PROCESSING --> v1_READY: v2 fails

    v2_PROCESSING --> v2_READY: processing succeeds

    v2_READY --> v1_SUPERSEDED: atomically activate v2
```

Final successful transaction will eventually do:

```text
v2 → READY
document.activeVersionId → v2
v1 → SUPERSEDED
```

together.

---

# 37. Why Old Version Stays Active

Imagine:

```text
v1 = correct working PDF
v2 = corrupted replacement
```

Bad system:

```text
upload v2
↓
v2 immediately active
↓
processing fails
↓
document broken
```

DocLens:

```text
v1 stays active
↓
v2 uploads
↓
v2 processing fails
↓
v1 still works
```

This directly supports the product requirement.

---

# 38. Tenant-Scoped Repository Queries

Every document query includes:

```text
ownerId = tenant.ownerId
```

Example:

```mermaid
flowchart TD
    REQUEST["Get Document X"]

    REQUEST --> TENANT["ownerId = User A"]

    TENANT --> QUERY["WHERE
id = X
AND
ownerId = User A"]

    QUERY --> DB[(Documents)]

    DB --> MATCH{Found?}

    MATCH -->|Yes| RETURN[Return]
    MATCH -->|No| NOTFOUND[404]
```

---

# 39. Why We Return 404 for Other Users' Documents

Suppose User A requests a document belonging to User B.

We should not reveal:

```text
Yes, that document exists,
but you cannot access it.
```

That leaks information.

Instead the tenant-scoped query produces no row.

Result:

```text
404 Document not found
```

The caller cannot distinguish:

```text
does not exist
```

from:

```text
exists but belongs to someone else
```

This is safer.

---

# 40. Listing Documents

Endpoint:

```text
GET /api/v1/documents
```

supports pagination.

Default:

```text
page = 1
limit = 20
```

Maximum limit:

```text
100
```

Flow:

```mermaid
flowchart TD
    REQUEST[List Documents]

    REQUEST --> TENANT[TenantContext]

    TENANT --> QUERY["WHERE
ownerId = tenant.ownerId
AND deletedAt IS NULL"]

    QUERY --> ORDER[ORDER BY createdAt DESC]

    ORDER --> PAGE[skip + take]

    PAGE --> RESULT[Documents + Total Count]
```

---

# 41. Pagination Response

Conceptually:

```json
{
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "totalPages": 0
  }
}
```

The client receives both:

```text
records
+
pagination information
```

---

# 42. Document Detail

Endpoint:

```text
GET /api/v1/documents/:documentId
```

returns the document and its versions.

Concept:

```text
Annual Report
│
├── v2 PENDING_UPLOAD
└── v1 READY
```

Versions are ordered newest first.

---

# 43. Deletion Goal

Assignment rule:

> Delete means gone.

Deleting a document should eventually remove:

```text
original PDF
document versions
chunks
embeddings
citations linked through chunks
document metadata
processing data
```

At the current phase, chunks do not yet exist for uploaded PDFs.

But database cascade relationships are already designed for later cleanup.

---

# 44. Deletion Is a Multi-System Operation

Deletion affects:

```text
PostgreSQL
+
Supabase Storage
```

There is no single transaction that can atomically control both systems.

Therefore deletion needs a safe order.

---

# 45. Deletion Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant API as API
    participant DB as PostgreSQL
    participant S as Storage

    C->>API: DELETE document

    API->>DB: Verify tenant ownership

    API->>DB: Mark document DELETING
    API->>DB: Mark versions DELETING

    API->>S: Delete all version files

    alt Storage deletion succeeds
        S-->>API: Success
        API->>DB: Hard-delete document
        DB-->>API: Cascades children
        API-->>C: 204
    else Storage deletion fails
        S-->>API: Failure
        API-->>C: Storage error
        Note over DB: DELETING state remains for retry
    end
```

---

# 46. Why Mark DELETING First?

Bad order:

```text
delete database
↓
storage deletion fails
↓
orphan PDF remains
```

Now the application no longer knows which Storage file must be removed.

Better:

```text
mark DELETING
↓
keep storage keys
↓
delete Storage
↓
hard-delete metadata
```

If Storage fails:

```text
database still knows what must be cleaned up
```

---

# 47. Why Hard Delete at the End?

Once Storage cleanup succeeds:

```text
document database row
+
versions
```

are hard-deleted.

Because relationships use cascading deletion, future derived data can also disappear through the relational graph.

Concept:

```mermaid
flowchart TD
    DOCUMENT[Document]

    DOCUMENT --> VERSION[Document Versions]

    VERSION --> CHUNKS[Chunks]

    CHUNKS --> CITATIONS[Citations]

    DOCUMENT -. DELETE CASCADE .-> VERSION
    VERSION -. DELETE CASCADE .-> CHUNKS
    CHUNKS -. DELETE CASCADE .-> CITATIONS
```

---

# 48. Deletion Failure Is Recoverable

If Storage deletion fails:

```text
status = DELETING
```

remains.

That is useful.

The system does not pretend deletion succeeded.

Future cleanup/retry logic can find:

```text
documents stuck in DELETING
```

and retry cleanup.

---

# 49. Database Status Lifecycle

Current document lifecycle:

```mermaid
stateDiagram-v2
    [*] --> PENDING_UPLOAD

    PENDING_UPLOAD --> UPLOADED

    PENDING_UPLOAD --> FAILED

    UPLOADED --> PROCESSING

    PROCESSING --> READY

    PROCESSING --> FAILED

    READY --> DELETING

    FAILED --> DELETING

    PENDING_UPLOAD --> DELETING

    DELETING --> DELETED
```

Current physical deletion may remove the DB row after successful cleanup instead of keeping a final persistent `DELETED` row.

The enum still supports `DELETED` for lifecycle semantics and future cleanup strategies.

---

# 50. Document Version Lifecycle

```mermaid
stateDiagram-v2
    [*] --> PENDING_UPLOAD

    PENDING_UPLOAD --> UPLOADED

    PENDING_UPLOAD --> FAILED

    UPLOADED --> PROCESSING

    PROCESSING --> READY

    PROCESSING --> FAILED

    READY --> SUPERSEDED

    READY --> DELETING

    SUPERSEDED --> DELETING

    FAILED --> DELETING

    DELETING --> DELETED
```

Some transitions belong to the upcoming ingestion/RAG phase.

---

# 51. Storage Adapter Boundary

Supabase SDK calls live only inside:

```text
infrastructure/supabase/storage.client.ts
```

Application logic does not call Supabase everywhere.

```mermaid
flowchart LR
    SERVICE[Document Service]

    SERVICE --> ADAPTER[Storage Adapter]

    ADAPTER --> SUPA[Supabase Storage]
```

This makes it easier to:

```text
test services
change providers
handle provider errors
keep provider code isolated
```

---

# 52. Storage Operations

The adapter currently exposes three important operations.

```mermaid
flowchart TD
    ADAPTER[Storage Adapter]

    ADAPTER --> SIGN[Create Signed Upload]
    ADAPTER --> INFO[Read Object Metadata]
    ADAPTER --> REMOVE[Remove Objects]
```

No Storage SDK calls need to live in controllers or repositories.

---

# 53. Secret Key Rule

The backend introduces:

```text
SUPABASE_SECRET_KEY
```

Rule:

> Never expose this value to the frontend.

Architecture:

```mermaid
flowchart TD
    SECRET[SUPABASE_SECRET_KEY]

    SECRET --> API[Backend]

    API --> STORAGE[Private Storage]

    SECRET -. NEVER .-> WEB[Browser]
```

The browser receives only temporary signed upload information.

---

# 54. Storage Bucket

Current configurable bucket:

```text
SUPABASE_DOCUMENTS_BUCKET
```

Default:

```text
documents
```

This bucket must be private.

The application should never make uploaded user documents publicly readable.

---

# 55. New Environment Variables

This phase adds:

```dotenv
SUPABASE_SECRET_KEY="..."
SUPABASE_DOCUMENTS_BUCKET="documents"
```

Complete Supabase responsibility:

```text
SUPABASE_URL
    → Supabase project

SUPABASE_PUBLISHABLE_KEY
    → Auth/client-safe project access

SUPABASE_SECRET_KEY
    → trusted backend Storage operations

SUPABASE_DOCUMENTS_BUCKET
    → private PDF bucket
```

---

# 56. Controller Error Mapping

Business errors are translated into HTTP errors.

```mermaid
flowchart TD
    ERROR[Document Error]

    ERROR --> TYPE{Type}

    TYPE -->|Not Found| E404[404]
    TYPE -->|Invalid State| E409[409]
    TYPE -->|Verification Failed| E422[422]
    TYPE -->|Storage Failure| E502[502]
    TYPE -->|Unexpected| E500[Central Error Handler]
```

---

# 57. Important HTTP Responses

| Status | Meaning |
|---:|---|
| `201` | Upload request/version created |
| `200` | Successful read or confirmation |
| `204` | Successful deletion |
| `400` | Invalid request |
| `401` | Not authenticated |
| `404` | Document unavailable to this tenant |
| `409` | Invalid lifecycle transition |
| `422` | Uploaded file failed verification |
| `502` | Storage provider problem |

---

# 58. Invalid State Protection

Example:

A version is already:

```text
UPLOADED
```

Client tries to confirm it again.

The repository checks:

```text
status must equal PENDING_UPLOAD
```

Otherwise:

```text
409 INVALID_DOCUMENT_STATE
```

This prevents accidental lifecycle corruption.

---

# 59. OpenAPI Documentation

The document endpoints are also included in:

```text
/openapi.json
/docs
```

The Swagger view now documents:

```text
create upload
list
detail
replacement upload
confirm upload
delete
```

This keeps API behavior discoverable.

---

# 60. Testing Strategy

Two new test files were added:

```text
document.service.test.ts
document.routes.test.ts
```

They test different responsibilities.

```mermaid
flowchart TD
    TESTS[Document Tests]

    TESTS --> SERVICE[Service Tests]
    TESTS --> ROUTES[Controller / Route Tests]

    SERVICE --> BUSINESS[Lifecycle Rules]
    SERVICE --> STORAGE[Storage Coordination]

    ROUTES --> VALIDATION[Input Validation]
    ROUTES --> HTTP[HTTP Errors]
```

---

# 61. Service Tests

Current service tests verify:

```text
signed upload creation
cleanup when signed URL creation fails
successful upload confirmation
size mismatch rejection
storage-before-database deletion ordering
```

Visual:

```mermaid
flowchart TD
    SERVICE_TESTS[Service Tests]

    SERVICE_TESTS --> T1[Create Upload]
    SERVICE_TESTS --> T2[Compensate Failure]
    SERVICE_TESTS --> T3[Confirm Upload]
    SERVICE_TESTS --> T4[Reject Size Mismatch]
    SERVICE_TESTS --> T5[Safe Delete Ordering]
```

---

# 62. Route Validation Tests

Current request-level tests verify:

```text
non-PDF rejected
file larger than 25 MB rejected
invalid UUID rejected
```

```mermaid
flowchart TD
    INPUT[Request]

    INPUT --> PDF{PDF?}
    INPUT --> SIZE{<= 25 MB?}
    INPUT --> UUID{Valid UUID?}

    PDF -->|No| E400[400]
    SIZE -->|No| E400
    UUID -->|No| E400
```

---

# 63. Current Test Result

At the current implementation checkpoint:

```text
Test Files: 4 passed
Tests:      16 passed
```

The test groups now cover:

```text
API foundation
Authentication
Document service
Document validation/routes
```

---

# 64. What This Phase Does Not Do

This phase intentionally does **not** parse PDFs.

It does not:

```text
extract text
extract tables
create chunks
create embeddings
perform vector search
generate Gemini answers
activate processed replacement versions
```

Those belong to later phases.

---

# 65. Why We Separate Upload From Processing

Uploading and understanding a document are different jobs.

```mermaid
flowchart LR
    UPLOAD[Upload Lifecycle]

    UPLOAD --> STORED[PDF Stored]

    STORED --> INGEST[Ingestion Lifecycle]

    INGEST --> EXTRACT[Extract]
    EXTRACT --> CHUNK[Chunk]
    CHUNK --> EMBED[Embed]
    EMBED --> READY[READY]
```

This separation makes failures easier to understand.

For example:

```text
Upload success
+
PDF parsing failure
```

is different from:

```text
Upload failure
```

---

# 66. Future Processing Flow

Next AI/backend phase will extend:

```mermaid
flowchart TD
    UPLOADED[UPLOADED]

    UPLOADED --> PROCESSING[PROCESSING]

    PROCESSING --> EXTRACT[PDF Extraction]
    EXTRACT --> CHUNKS[Chunk Creation]
    CHUNKS --> EMBED[Embeddings]

    EMBED --> SUCCESS{Successful?}

    SUCCESS -->|Yes| READY[READY]
    SUCCESS -->|No| FAILED[FAILED]
```

---

# 67. Future Safe Replacement Activation

The most important future transaction will look like:

```mermaid
flowchart TD
    NEW["New Version Processing"]

    NEW --> SUCCESS{Successful?}

    SUCCESS -->|No| OLD["Old Version Remains Active"]

    SUCCESS -->|Yes| TX[Atomic Database Transaction]

    TX --> READY["New → READY"]
    TX --> ACTIVE["activeVersionId → New"]
    TX --> SUPER["Old → SUPERSEDED"]
```

This ensures retrieval never silently moves to an incomplete replacement.

---

# 68. Future Retrieval Rule

When RAG arrives, retrieval must use:

```text
tenant
+
document
+
activeVersionId
```

Never:

```text
all versions
```

Diagram:

```mermaid
flowchart LR
    QUESTION[Question]

    QUESTION --> TENANT[Tenant]
    TENANT --> DOCUMENT[Document]

    DOCUMENT --> ACTIVE[Active Version]

    ACTIVE --> CHUNKS[Only Active Chunks]

    CHUNKS --> RAG[RAG]
```

This prevents stale-version answers.

---

# 69. End-to-End Security Boundary

```mermaid
flowchart TD
    USER[User]

    USER --> JWT[JWT]

    JWT --> AUTH[Supabase Auth Verification]

    AUTH --> TENANT[TenantContext]

    TENANT --> DOCSERVICE[Document Service]

    DOCSERVICE --> REPO[Tenant-Scoped Repository]
    DOCSERVICE --> STORAGE[Private Storage Adapter]

    REPO --> DB[(PostgreSQL)]

    STORAGE --> BUCKET[(Private PDF Bucket)]

    DB --> PRIVATE[Only User Metadata]
    BUCKET --> PRIVATEPDF[Only Authorized File Paths]
```

---

# 70. Complete Initial Upload Mental Model

Remember initial upload in seven steps:

```text
1. Authenticate user
        ↓
2. Validate PDF metadata
        ↓
3. Create Document + Version
        ↓
4. Create signed private upload URL
        ↓
5. Browser uploads directly to Storage
        ↓
6. Backend verifies stored metadata
        ↓
7. Version becomes UPLOADED
```

---

# 71. Complete Replacement Mental Model

```text
Existing active version
        ↓
Create new PENDING_UPLOAD version
        ↓
Upload new PDF
        ↓
Verify upload
        ↓
New version becomes UPLOADED
        ↓
Old active version remains active
        ↓
Future ingestion processes new version
        ↓
Only successful processing changes activeVersionId
```

---

# 72. Complete Delete Mental Model

```text
Authenticate tenant
        ↓
Find tenant-owned document
        ↓
Mark document + versions DELETING
        ↓
Delete PDFs from private Storage
        ↓
If Storage fails → keep DELETING
        ↓
If Storage succeeds → hard-delete DB document
        ↓
Cascade derived records
```

---

# 73. Phase Architecture in One Diagram

```mermaid
flowchart TD
    CLIENT[Client]

    CLIENT --> AUTH[Authentication]

    AUTH --> TENANT[TenantContext]

    TENANT --> DOCS[Documents API]

    DOCS --> CREATE[Create]
    DOCS --> LIST[List]
    DOCS --> DETAIL[Detail]
    DOCS --> REPLACE[Replace]
    DOCS --> CONFIRM[Confirm]
    DOCS --> DELETE[Delete]

    CREATE --> SERVICE[Document Service]
    LIST --> SERVICE
    DETAIL --> SERVICE
    REPLACE --> SERVICE
    CONFIRM --> SERVICE
    DELETE --> SERVICE

    SERVICE --> REPOSITORY[Document Repository]
    SERVICE --> STORAGE[Supabase Storage Adapter]

    REPOSITORY --> DB[(PostgreSQL)]
    STORAGE --> PRIVATE[(Private PDF Storage)]
```

---

# 74. Phase Boundary

After this phase, DocLens has:

```text
✅ Backend foundation
✅ Database foundation
✅ Authentication
✅ Tenant isolation
✅ Document metadata
✅ Private upload architecture
✅ Initial document versions
✅ Replacement versions
✅ Upload verification
✅ Document list/detail
✅ Safe deletion lifecycle
✅ Document DTO validation
✅ Document tests

⏳ PDF extraction
⏳ Table extraction
⏳ Chunking
⏳ Embeddings
⏳ RAG retrieval
⏳ Conversations/chat
⏳ Gemini answers
⏳ Citations in answers
```

---

# 75. Commit

This chapter belongs to the same implementation commit as the document lifecycle code:

```text
feat: add document upload and lifecycle APIs
```

Documentation and implementation are treated as one feature.

---

# 76. Final Mental Model

The simplest way to understand this phase is:

```mermaid
flowchart LR
    AUTH[Who are you?]

    AUTH --> TENANT[Which data is yours?]

    TENANT --> DB[Create Document Metadata]

    DB --> SIGN[Authorize One Private Upload]

    SIGN --> STORAGE[Store PDF]

    STORAGE --> VERIFY[Verify Upload]

    VERIFY --> LIFECYCLE[Manage Versions]

    LIFECYCLE --> DELETE[Delete Safely]
```

In one sentence:

> DocLens keeps document metadata in PostgreSQL, keeps PDF bytes in private Supabase Storage, uploads files directly through temporary signed authorization, scopes every document operation to the authenticated tenant, keeps replacements separate until they are safely processed, and deletes Storage before removing the final database record.

---

# End of Chapter

**Next backend chapter:** `04_conversations_and_chat_api.md`

That chapter should be created together with the conversation and chat API implementation.