# 02 — Document Workflows

> **DocLens Engineering Book — Frontend Chapter 2**

This chapter documents the document-management frontend introduced by:

```text
feat: add frontend document workflows
```

## Purpose

Frontend Phase 1 established authentication, the protected shell, TanStack Query and the typed API boundary.

Phase 2 builds the first actual product workflow:

```text
PDF
 ↓
Validate
 ↓
Hash
 ↓
Request signed upload
 ↓
Upload directly to private Storage
 ↓
Ask backend to verify upload
 ↓
Render document lifecycle
```

The browser never proxies PDF bytes through the Express API.

## Main Architecture

```mermaid
flowchart TD
    USER[User selects PDF]

    USER --> VALIDATE[Browser validation]
    VALIDATE --> HASH[SHA-256]

    HASH --> API[Express API]
    API --> SIGN[Create signed Storage upload]

    SIGN --> WEB[Browser]
    WEB --> STORAGE[Private Supabase Storage]

    STORAGE --> CONFIRM[Confirm upload API]
    CONFIRM --> VERIFY[Backend verifies metadata]

    VERIFY --> DB[(PostgreSQL)]
```

## Why Direct Storage Upload?

The backend controls authorization, ownership and paths, but it does not need to carry the file bytes.

Bad flow:

```text
Browser
 ↓ 25 MB PDF
Express
 ↓ 25 MB PDF
Storage
```

DocLens uses:

```text
Browser
 ↓ metadata
Express
 ↓ signed capability
Browser
 ↓ PDF
Private Storage
```

This reduces API bandwidth and memory pressure.

## Upload Authorization

The browser calls:

```text
POST /api/v1/documents/upload-requests
```

with:

```text
document name
original filename
MIME type
size
SHA-256
```

The backend derives:

```text
owner ID
document ID
version ID
storage key
```

The browser does not control tenant ownership.

## Browser SHA-256

Before requesting the upload authorization, the frontend computes:

```text
SHA-256(file bytes)
```

using the browser Web Crypto API.

The value is sent to the backend and stored with the document version.

The current upload-confirmation step verifies Storage metadata such as size and content type.

Full byte-level checksum verification belongs to ingestion when the backend reads the actual PDF.

## PDF Validation

The frontend checks:

```text
.pdf filename
PDF MIME type when available
non-empty file
maximum 25 MB
```

The backend performs its own validation too.

Frontend validation improves UX.

Backend validation remains authoritative.

## Signed Upload

The server creates a temporary Supabase signed upload authorization.

The browser receives:

```text
bucket
path
token
signedUrl
expiry
```

The frontend uses the Storage SDK with:

```text
uploadToSignedUrl()
```

The Supabase server secret never reaches the browser.

## Upload Workflow States

The UI exposes meaningful stages:

```text
hashing
authorizing
uploading
verifying
complete
```

These are workflow stages rather than fake byte-count measurements.

```mermaid
stateDiagram-v2
    [*] --> Hashing
    Hashing --> Authorizing
    Authorizing --> Uploading
    Uploading --> Verifying
    Verifying --> Complete
    Hashing --> Failed
    Authorizing --> Failed
    Uploading --> Failed
    Verifying --> Failed
```

## Why Stage-Based Progress?

The supported Supabase JavaScript signed-upload helper performs the upload as one SDK operation.

DocLens therefore reports truthful workflow progress instead of pretending that it knows exact network-byte progress.

Future resumable uploads could provide byte-level progress for much larger files.

For the current 25 MB limit, standard signed upload is sufficient.

## Upload Confirmation

After Storage reports success, the browser calls:

```text
POST /api/v1/documents/:documentId/versions/:versionId/confirm-upload
```

The backend checks that the expected object exists and matches the declared Storage metadata.

Only then does the UI treat the upload as confirmed.

## Document Listing

The main `/app` route now contains:

```text
Upload panel
+
Document list
```

The document list comes from:

```text
GET /api/v1/documents?page=1&limit=20
```

through TanStack Query.

## Query Cache

Document server state uses query keys shaped approximately like:

```text
documents
documents/list/page/limit
documents/detail/documentId
```

After mutations:

```text
upload
replace
delete
```

the appropriate cached queries are invalidated or updated.

This prevents components from maintaining independent copies of server state.

## Lifecycle Rendering

The UI understands:

```text
PENDING_UPLOAD
UPLOADED
PROCESSING
READY
FAILED
DELETING
DELETED
```

Version rows additionally understand:

```text
SUPERSEDED
```

The UI does not collapse all non-ready states into a generic loading spinner.

## Why Lifecycle Visibility Matters

Document processing is asynchronous by nature.

A document may legitimately be:

```text
uploaded
but not yet processed
```

or:

```text
processing
but not yet ready
```

The UI should represent this truth instead of pretending every upload immediately becomes chat-ready.

## Document Detail Route

Each document has:

```text
/app/documents/:documentId
```

The route displays:

```text
name
document status
updated timestamp
all versions
version status
file sizes
page counts when known
active version marker
replacement workflow
delete action
```

## Version History

Versions are preserved as first-class records.

```mermaid
flowchart TD
    DOC[Document]

    DOC --> V1[v1]
    DOC --> V2[v2]
    DOC --> V3[v3]

    V1 --> A1[SUPERSEDED]
    V2 --> A2[ACTIVE / READY]
    V3 --> A3[UPLOADED / PROCESSING]
```

This is important for safe replacement semantics.

## Replacement Workflow

Replacement calls:

```text
POST /api/v1/documents/:documentId/versions/upload-requests
```

then uploads the file to the returned signed location and confirms it.

Crucially:

> Uploading a replacement does not immediately switch `activeVersionId`.

The previous active version remains usable until the new version is successfully processed.

## Replacement Safety

```mermaid
stateDiagram-v2
    [*] --> ExistingActive

    ExistingActive --> ReplacementUploaded
    ReplacementUploaded --> Processing

    Processing --> NewActive: success
    Processing --> ExistingActive: failure
```

The future ingestion phase is responsible for the atomic activation switch.

## Why the Frontend Does Not Activate Versions

Version activation is a backend data-integrity decision.

Allowing the browser to choose the active version could bypass processing and validation guarantees.

Therefore no frontend API exists for:

```text
setActiveVersion(versionId)
```

## Delete Workflow

The document detail page exposes a destructive delete action.

Before sending the request, the browser requires explicit confirmation.

It then calls:

```text
DELETE /api/v1/documents/:documentId
```

The backend remains responsible for:

```text
tenant validation
DELETING transition
Storage cleanup
database cascade cleanup
```

The frontend does not attempt to delete Storage objects directly.

## Delete Response

Successful deletion returns:

```text
204 No Content
```

Therefore the shared browser API client now has two request modes:

```text
apiRequest()
→ JSON response

apiRequestVoid()
→ successful response without JSON
```

Trying to parse a `204` response as JSON would be incorrect.

## Deletion Cache Handling

After successful deletion:

```text
detail cache removed
document list invalidated
user redirected to /app
```

This prevents deleted data from remaining visible through stale client cache.

## Error Handling

Document mutations can surface backend errors such as:

```text
VALIDATION_ERROR
DOCUMENT_NOT_FOUND
INVALID_DOCUMENT_STATE
UPLOAD_VERIFICATION_FAILED
STORAGE_ERROR
RATE_LIMIT_EXCEEDED
```

The browser API client already converts the backend error envelope into `ApiClientError`.

UI components display the safe backend message.

## Tenant Isolation

The frontend never supplies an `ownerId`.

Every request follows:

```text
Supabase browser session
 ↓
access token
 ↓
Authorization header
 ↓
Express auth middleware
 ↓
verified user
 ↓
TenantContext
 ↓
tenant-scoped repository
```

Even a manually modified browser request cannot select another tenant by changing frontend state.

## Storage Security

The browser knows only the short-lived signed upload capability returned for the current document version.

It never receives:

```text
SUPABASE_SECRET_KEY
DATABASE_URL
storage service credentials
```

## Current Document Page State

The current UX intentionally focuses on document management.

Chat is not rendered here yet.

A document becoming `READY` will matter during the AI/RAG and chat phases.

## Current Limitations

Phase 2 does not yet implement:

```text
PDF preview
download links
AI ingestion
automatic status polling
resumable uploads
byte-level upload progress
drag-and-drop
chat
citations
```

Those features are either unnecessary for the take-home core or belong to later phases.

## Why No Automatic Polling Yet?

The backend does not yet have asynchronous ingestion.

Repeatedly polling `PROCESSING` documents before such a pipeline exists would add complexity without delivering value.

Once ingestion exists, TanStack Query can add status polling only while a document is processing.

## Why Standard Upload Instead of Resumable Upload?

Current maximum PDF size is:

```text
25 MB
```

For this limit, the standard signed-upload flow is sufficiently simple and reliable.

Resumable uploads would be a future improvement if much larger documents became a requirement.

## Main Mental Model

```mermaid
flowchart TD
    FILE[Local PDF]

    FILE --> VALIDATE[Client validation]
    VALIDATE --> HASH[SHA-256]

    HASH --> AUTHORIZE[Backend authorization]

    AUTHORIZE --> SIGNED[Signed upload token]

    SIGNED --> STORAGE[Private Storage]

    STORAGE --> VERIFY[Backend verification]

    VERIFY --> DOCUMENT[Document UI]

    DOCUMENT --> REPLACE[Safe replacement]
    DOCUMENT --> DELETE[Safe deletion]
```

The frontend coordinates the workflow.

The backend remains authoritative for security and document lifecycle.

# Next

Frontend Chapter 3 will cover:

```text
conversation creation
message state
chat UX
citation rendering
```

in:

```text
docs/frontend/03_chat_citations_and_state.md
```