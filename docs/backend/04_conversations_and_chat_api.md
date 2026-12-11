# 04 — Conversations and Chat API

> **DocLens Engineering Book — Backend Chapter 4**

This chapter explains how DocLens stores conversations and messages before AI and RAG are added.

Feature commit:

```text
feat: add conversation and chat APIs
```

---

# 1. What Does This Phase Add?

Before this phase, DocLens could:

```text
Authenticate user
      ↓
Upload PDF
      ↓
Manage document versions
```

Now we add:

```text
Document
      ↓
Conversation
      ↓
User Messages
      ↓
Future AI Answer
      ↓
Assistant Message
      ↓
Citations
```

The AI part is **not implemented in this phase**.

---

# 2. Why Build Chat Before AI?

AI generation should not control the basic chat data model.

We first need a stable place to store:

```text
conversation
messages
roles
citations
timestamps
document scope
tenant ownership
```

Then AI becomes one producer of assistant messages.

```mermaid
flowchart LR
    USER[User Message]

    USER --> CHAT[Conversation System]

    CHAT --> FUTURE[Future RAG Pipeline]

    FUTURE --> ASSISTANT[Assistant Message]

    ASSISTANT --> CHAT
```

---

# 3. Main Architecture

```mermaid
flowchart TD
    CLIENT[Authenticated Client]

    CLIENT --> AUTH[Auth Middleware]

    AUTH --> TENANT[TenantContext]

    TENANT --> ROUTER[Conversation Router]

    ROUTER --> CONTROLLER[Controller]

    CONTROLLER --> SERVICE[Conversation Service]

    SERVICE --> REPOSITORY[Conversation Repository]

    REPOSITORY --> PRISMA[Prisma]

    PRISMA --> DB[(PostgreSQL)]
```

---

# 4. Conversation Belongs to One Document

Each conversation has:

```text
documentId
```

Model:

```mermaid
erDiagram
    UserProfile ||--o{ Conversation : owns

    Document ||--o{ Conversation : has

    Conversation ||--o{ Message : contains

    Message ||--o{ Citation : contains

    DocumentChunk ||--o{ Citation : supports
```

This gives every conversation an explicit document scope.

---

# 5. Why One Document Per Conversation?

Future RAG must know:

> Which document is this question about?

Without an explicit relationship:

```text
Conversation
   ?
   ?
   ?
Which PDF?
```

With `documentId`:

```mermaid
flowchart LR
    CONVERSATION[Conversation]

    CONVERSATION --> DOCUMENT[One Document]

    DOCUMENT --> ACTIVE[Active Version]

    ACTIVE --> CHUNKS[Allowed Chunks]

    CHUNKS --> RAG[Future Retrieval]
```

This is simple and safe.

---

# 6. Future RAG Scope

Later retrieval will follow:

```text
authenticated tenant
      ↓
conversation
      ↓
document
      ↓
activeVersionId
      ↓
chunks
```

Not:

```text
all chunks in database
```

Diagram:

```mermaid
flowchart TD
    QUESTION[Question]

    QUESTION --> CONV[Conversation]

    CONV --> DOC[Document]

    DOC --> ACTIVE[Active Version]

    ACTIVE --> SEARCH[Search Only These Chunks]
```

---

# 7. Database Relationship

The Conversation model contains:

```text
id
ownerId
documentId
title
createdAt
updatedAt
deletedAt
```

Visual:

```mermaid
flowchart TD
    USER[UserProfile]

    USER -->|owns| CONVERSATION[Conversation]

    DOCUMENT[Document]

    DOCUMENT -->|scope| CONVERSATION

    CONVERSATION --> MESSAGES[Messages]
```

---

# 8. Why Store Both ownerId and documentId?

Technically the document already has an owner.

But storing `ownerId` directly on Conversation makes tenant queries simple and explicit.

Safe query:

```text
WHERE
conversation.id = ?
AND
conversation.ownerId = authenticatedUser.id
```

This avoids relying on indirect ownership checks everywhere.

---

# 9. Document Deletion Cascade

The database relation uses:

```text
Document
   ↓ onDelete Cascade
Conversation
```

Conversation already cascades to Message.

Message cascades to Citation.

So:

```mermaid
flowchart TD
    DELETE[Delete Document]

    DELETE --> CONV[Delete Conversations]

    CONV --> MSG[Delete Messages]

    MSG --> CITE[Delete Citations]
```

This supports the project rule:

> Delete means gone.

---

# 10. Conversation Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/v1/conversations` | Create conversation |
| `GET` | `/api/v1/conversations` | List conversations |
| `GET` | `/api/v1/conversations/:conversationId` | Conversation + messages |
| `POST` | `/api/v1/conversations/:conversationId/messages` | Add user message |
| `DELETE` | `/api/v1/conversations/:conversationId` | Delete conversation |

All endpoints require authentication.

---

# 11. Conversation Creation

Request:

```json
{
  "documentId": "document-uuid",
  "title": "Annual Report Questions"
}
```

`title` is optional.

Flow:

```mermaid
sequenceDiagram
    participant C as Client
    participant API as API
    participant DB as PostgreSQL

    C->>API: POST /conversations

    API->>API: Verify JWT
    API->>API: Build TenantContext

    API->>DB: Find document by id + ownerId

    alt Document not owned
        DB-->>API: No row
        API-->>C: 404
    else Document owned
        API->>DB: Create Conversation
        DB-->>API: Conversation
        API-->>C: 201
    end
```

---

# 12. Tenant Isolation During Creation

Unsafe:

```text
Find document where id = documentId
```

Safe:

```text
Find document where:

id = documentId
AND
ownerId = tenant.ownerId
AND
deletedAt IS NULL
```

Diagram:

```mermaid
flowchart TD
    REQUEST[Create Conversation]

    REQUEST --> TENANT[Authenticated ownerId]

    TENANT --> QUERY[
      document.id = requestedId
      AND ownerId = tenant.ownerId
    ]

    QUERY --> MATCH{Found?}

    MATCH -->|Yes| CREATE[Create Conversation]

    MATCH -->|No| HIDE[404]
```

---

# 13. Why 404 Instead of 403?

Suppose User A asks for User B's document.

Returning:

```text
403 — You cannot access this document
```

would confirm that the document exists.

Instead:

```text
404
```

does not reveal whether the document exists.

---

# 14. Conversation Listing

Endpoint:

```text
GET /api/v1/conversations
```

uses pagination.

Flow:

```mermaid
flowchart TD
    REQUEST[List Conversations]

    REQUEST --> TENANT[TenantContext]

    TENANT --> QUERY[
      WHERE ownerId = tenant.ownerId
      AND deletedAt IS NULL
    ]

    QUERY --> SORT[
      ORDER BY updatedAt DESC
    ]

    SORT --> PAGE[Pagination]

    PAGE --> RESPONSE[Conversation Summaries]
```

---

# 15. Why Sort by updatedAt?

The most recently active conversations should appear first.

Example:

```text
Today       → Revenue Questions
Yesterday   → Contract Review
Last Week   → Product Specs
```

Whenever a new message is added:

```text
conversation.updatedAt
```

is refreshed.

---

# 16. Conversation Summary

A list item contains:

```text
id
title
document
message count
createdAt
updatedAt
```

Concept:

```json
{
  "id": "...",
  "title": "Revenue Questions",
  "document": {
    "id": "...",
    "name": "Annual Report",
    "status": "READY",
    "activeVersionId": "..."
  },
  "messageCount": 4
}
```

---

# 17. Conversation Detail

Endpoint:

```text
GET /api/v1/conversations/:conversationId
```

returns:

```text
conversation
document scope
all messages
citations for assistant messages
```

Diagram:

```mermaid
flowchart TD
    CONV[Conversation]

    CONV --> DOC[Document]

    CONV --> M1[User Message]
    CONV --> M2[Assistant Message]

    M2 --> C1[Citation]
    M2 --> C2[Citation]
```

---

# 18. Message Roles

Current roles:

```text
USER
ASSISTANT
```

Defined by the database enum:

```text
MessageRole
```

Meaning:

```text
USER
→ question/message from the human

ASSISTANT
→ generated answer from DocLens
```

---

# 19. User Message Creation

Endpoint:

```text
POST
/api/v1/conversations/:conversationId/messages
```

Body:

```json
{
  "content": "What was the total revenue?"
}
```

Flow:

```mermaid
sequenceDiagram
    participant C as Client
    participant API as API
    participant DB as PostgreSQL

    C->>API: User message

    API->>DB: Find conversation by id + tenant

    alt Conversation not owned
        DB-->>API: None
        API-->>C: 404
    else Conversation owned
        API->>DB: Create USER message
        API->>DB: Update conversation.updatedAt
        API-->>C: 201 Message
    end
```

---

# 20. Message Validation

Messages must:

```text
not be empty
not be whitespace only
be <= 4000 characters
```

Validation happens before database access.

```mermaid
flowchart LR
    CONTENT[Message Content]

    CONTENT --> ZOD[Zod Validation]

    ZOD -->|Invalid| ERROR[400]

    ZOD -->|Valid| SERVICE[Conversation Service]
```

---

# 21. Automatic Conversation Title

A title is optional when the conversation is created.

If no title exists, the first user message becomes the title.

Example:

```text
First message:

What were the major sources of revenue in 2026?
```

becomes:

```text
What were the major sources of revenue in 2026?
```

Long titles are limited to 80 characters.

```mermaid
flowchart TD
    MESSAGE[First User Message]

    MESSAGE --> TITLE{Conversation has title?}

    TITLE -->|Yes| KEEP[Keep Existing Title]

    TITLE -->|No| GENERATE[Generate Short Title]

    GENERATE --> SAVE[Save Conversation Title]
```

No AI is used to create the title.

---

# 22. Why No AI Title Generation Yet?

We avoid unnecessary AI calls.

The first user question is already meaningful enough for a conversation list.

Future enhancement could generate better titles, but it is not required.

---

# 23. Assistant Messages Are Internal

Important security rule:

> The browser cannot create an ASSISTANT message.

There is no endpoint like:

```text
POST /assistant-message
```

The browser can only submit:

```text
USER
```

messages.

Future RAG code will call:

```text
ConversationService.appendAssistantMessage()
```

internally.

---

# 24. Why This Matters

If clients could create assistant messages:

```text
Client
  ↓
fake "AI answer"
  ↓
fake citations
```

could be stored as trusted system output.

Instead:

```mermaid
flowchart LR
    BROWSER[Browser]

    BROWSER --> USER[USER Message]

    RAG[Trusted Server RAG Pipeline]

    RAG --> ASSISTANT[ASSISTANT Message]
```

---

# 25. Citation-Ready Data Model

Assistant messages can already support citations.

```mermaid
erDiagram
    Message ||--o{ Citation : has
    DocumentChunk ||--o{ Citation : supports
```

A Citation contains:

```text
messageId
chunkId
quote
```

When returned to the client we also expose:

```text
pageNumber
```

from the linked chunk.

---

# 26. Future Citation Response

Future assistant response can look conceptually like:

```json
{
  "role": "ASSISTANT",
  "content": "Revenue increased by 18%.",
  "citations": [
    {
      "chunkId": "...",
      "quote": "Revenue increased...",
      "pageNumber": 12
    }
  ]
}
```

---

# 27. Citation Security

A future assistant message is not allowed to cite arbitrary chunks.

Before storing citations:

```text
conversation
      ↓
document
      ↓
activeVersionId
      ↓
allowed chunks
```

The repository checks all citation chunk IDs.

---

# 28. Citation Validation Flow

```mermaid
flowchart TD
    CITATIONS[Proposed Citation Chunk IDs]

    CITATIONS --> CONVERSATION[Conversation]

    CONVERSATION --> DOC[Conversation Document]

    DOC --> ACTIVE[Active Version]

    ACTIVE --> QUERY[
      Find chunks where
      id IN citationIds
      AND versionId = activeVersionId
    ]

    QUERY --> ALL{All Found?}

    ALL -->|No| REJECT[Reject Assistant Message]

    ALL -->|Yes| SAVE[Save Message + Citations]
```

---

# 29. Why Active Version Matters

Suppose:

```text
v1 → old report
v2 → current report
```

If `v2` is active, an assistant answer must not cite `v1`.

Bad:

```text
answer based on v2
citation from v1
```

DocLens prevents this during persistence.

---

# 30. Stale Citation Protection

The repository requires:

```text
citation.versionId
=
document.activeVersionId
```

Concept:

```mermaid
flowchart LR
    OLD[v1 SUPERSEDED]

    NEW[v2 ACTIVE]

    QUESTION[Question]

    QUESTION --> NEW

    OLD -. cannot cite .-> ANSWER[Assistant Answer]

    NEW --> ANSWER
```

---

# 31. Conversation Repository

The repository owns Prisma access.

```text
createConversationForTenant()
listConversationsForTenant()
getConversationForTenant()
appendUserMessage()
appendAssistantMessage()
deleteConversationForTenant()
```

All private operations receive:

```text
TenantContext
```

---

# 32. TenantContext

Recall:

```ts
{
  ownerId: authenticatedUser.id
}
```

Every conversation access uses it.

```mermaid
flowchart LR
    JWT[Verified JWT]

    JWT --> USER[user.id]

    USER --> TENANT[TenantContext]

    TENANT --> REPOSITORY[Conversation Repository]

    REPOSITORY --> FILTER[
      ownerId = tenant.ownerId
    ]
```

---

# 33. Cross-Tenant Attack Example

User A owns:

```text
Conversation AAA
```

User B tries:

```text
GET /conversations/AAA
```

Repository query:

```text
WHERE
id = AAA
AND
ownerId = USER_B
```

Database row:

```text
id = AAA
ownerId = USER_A
```

No match.

Result:

```text
404
```

---

# 34. Real Database Isolation Test

Unlike only mocked service tests, this phase also adds a real repository test against PostgreSQL.

Test:

```text
User A
User B

Document A → User A
Document B → User B
```

Then:

```text
User A tries to create conversation on Document B
```

Expected:

```text
blocked
```

And:

```text
User B tries to read User A conversation
```

Expected:

```text
blocked
```

---

# 35. Tenant Isolation Test Diagram

```mermaid
flowchart TD
    A[User A]
    B[User B]

    DA[Document A]
    DB[Document B]

    CA[Conversation A]

    A --> DA
    B --> DB
    DA --> CA

    A -->|Allowed| CA

    B -. BLOCKED .-> CA

    A -. BLOCKED .-> DB
```

---

# 36. Why This Test Is Important

Mock tests can verify:

```text
function calls
validation
service logic
```

But they cannot prove the actual Prisma query has the tenant condition.

The repository integration test verifies the real database behavior.

---

# 37. Conversation Deletion

Endpoint:

```text
DELETE
/api/v1/conversations/:conversationId
```

The repository performs a tenant-scoped delete.

```text
DELETE conversation
WHERE
id = requestedId
AND
ownerId = authenticatedTenant
```

---

# 38. Delete Cascade

Conversation deletion automatically removes:

```text
Conversation
    ↓
Messages
    ↓
Citations
```

Diagram:

```mermaid
flowchart TD
    DELETE[Delete Conversation]

    DELETE --> CONV[Conversation]

    CONV --> MSG[Messages]

    MSG --> CITE[Citations]

    CITE --> GONE[Gone]
```

---

# 39. Why Hard Delete Conversation?

A user explicitly deleting a conversation does not need hidden historical messages retained by the application.

For privacy and simplicity:

```text
conversation delete
=
actual delete
```

---

# 40. Document Delete and Chat Delete

There are two cleanup paths.

### User deletes conversation

```text
Conversation
 ↓
Messages
 ↓
Citations
```

### User deletes document

```text
Document
 ↓
Conversations
 ↓
Messages
 ↓
Citations
```

This gives clean data ownership.

---

# 41. Message Ordering

Conversation details return messages in:

```text
createdAt ASC
```

So:

```text
oldest
 ↓
newest
```

which matches normal chat reading order.

---

# 42. Conversation Ordering

Conversation list returns:

```text
updatedAt DESC
```

So:

```text
most recently active
 ↓
oldest
```

This matches common chat applications.

---

# 43. Pagination

Conversation listing uses the shared pagination contract:

```text
page
limit
```

Defaults:

```text
page = 1
limit = 20
```

Maximum:

```text
limit = 100
```

---

# 44. Layer Responsibilities

```mermaid
flowchart TD
    ROUTE[Routes]

    ROUTE --> CONTROLLER[Controller]

    CONTROLLER --> SERVICE[Service]

    SERVICE --> REPOSITORY[Repository]

    REPOSITORY --> DB[(PostgreSQL)]
```

### Route

Defines URL and HTTP method.

### Controller

Handles:

```text
HTTP input
Zod validation
HTTP errors
responses
```

### Service

Handles:

```text
title generation
DTO mapping
conversation workflow
future AI integration point
```

### Repository

Handles:

```text
tenant-scoped Prisma queries
transactions
messages
citations
database cascades
```

---

# 45. No AI Yet

This phase deliberately does not contain:

```text
Gemini
embeddings
vector search
prompt construction
PDF retrieval
answer generation
```

Why?

Because:

```text
chat persistence
```

and:

```text
AI reasoning
```

are separate concerns.

---

# 46. Future AI Flow

Later:

```mermaid
sequenceDiagram
    participant U as User
    participant API as Conversation API
    participant RAG as RAG Service
    participant DB as PostgreSQL
    participant G as Gemini

    U->>API: Send question

    API->>DB: Save USER message

    API->>RAG: Generate answer

    RAG->>DB: Retrieve active-version evidence

    DB-->>RAG: Chunks

    RAG->>G: Prompt + evidence

    G-->>RAG: Answer

    RAG->>DB: Save ASSISTANT message + citations

    API-->>U: Answer + citations
```

The current phase builds everything around this future pipeline.

---

# 47. Future RAG Rule

Retrieval must use:

```text
authenticated user
+
conversation document
+
active version
```

Formally:

```text
ownerId
AND
documentId
AND
activeVersionId
```

before vector search.

---

# 48. Why This Prevents Cross-Tenant RAG Leakage

Unsafe RAG:

```text
vector search all chunks
        ↓
filter later
```

A foreign chunk might already reach model context.

Safe RAG:

```mermaid
flowchart TD
    QUESTION[Question]

    QUESTION --> FILTER[
      Tenant + Document + Active Version
    ]

    FILTER --> VECTOR[Vector Search]

    VECTOR --> EVIDENCE[Safe Evidence]

    EVIDENCE --> GEMINI[Gemini]
```

Filtering happens before evidence reaches the model.

---

# 49. Validation Limits

Conversation title:

```text
max 120 characters
```

Chat message:

```text
max 4000 characters
```

Why limits?

```text
avoid abuse
avoid huge API payloads
control future prompt size
simplify UI
```

---

# 50. API Security Boundary

```mermaid
flowchart TD
    CLIENT[Client]

    CLIENT --> JWT[Bearer JWT]

    JWT --> AUTH[Auth Middleware]

    AUTH --> TENANT[TenantContext]

    TENANT --> CONVERSATION[Conversation API]

    CONVERSATION --> REPOSITORY[Tenant Scoped Repository]

    REPOSITORY --> DB[(PostgreSQL)]
```

The client never provides the trusted `ownerId`.

---

# 51. What Client Can Control

Client can provide:

```text
documentId
title
conversationId in URL
message content
```

These are all treated as untrusted inputs.

---

# 52. What Client Cannot Control

Client cannot control:

```text
ownerId
message role = ASSISTANT
citation ownership
activeVersionId
tenant context
```

Those come from trusted server logic.

---

# 53. Error Behavior

Common responses:

| HTTP | Meaning |
|---:|---|
| `201` | Conversation/message created |
| `200` | Read succeeded |
| `204` | Deleted |
| `400` | Bad input |
| `401` | Authentication missing/invalid |
| `404` | Conversation/document not available to tenant |
| `409` | Invalid trusted citation state |
| `500` | Unexpected server error |

---

# 54. Test Structure

This phase adds:

```text
conversation.service.test.ts
conversation.routes.test.ts
conversation.repository.test.ts
```

Different purposes:

```mermaid
flowchart TD
    TESTS[Conversation Tests]

    TESTS --> SERVICE[Service Tests]

    TESTS --> ROUTES[Validation Tests]

    TESTS --> REPO[Real DB Tenant Tests]
```

---

# 55. Service Tests

Service tests verify:

```text
conversation creation
document scope passed correctly
fallback title generation
title truncation
tenant-aware deletion
```

---

# 56. Route Tests

Route tests verify:

```text
invalid document UUID rejected
empty message rejected
invalid conversation UUID rejected
```

---

# 57. Repository Tests

Repository tests verify:

```text
User A cannot create chat for User B document

User B cannot read User A conversation
```

This directly tests the privacy boundary.

---

# 58. Complete Current Chat Data Flow

```mermaid
flowchart TD
    USER[User]

    USER --> LOGIN[Authenticated]

    LOGIN --> DOCUMENT[Owned Document]

    DOCUMENT --> CONVERSATION[Conversation]

    CONVERSATION --> MESSAGE[USER Message]

    MESSAGE --> STORAGE[(PostgreSQL)]

    STORAGE --> FUTURE[RAG Later]

    FUTURE --> ASSISTANT[ASSISTANT Message]

    ASSISTANT --> CITATIONS[Citations]
```

---

# 59. Conversation Lifecycle

```mermaid
stateDiagram-v2
    [*] --> CREATED

    CREATED --> ACTIVE: first message

    ACTIVE --> ACTIVE: more messages

    ACTIVE --> DELETED: user deletes conversation

    DELETED --> [*]
```

There is no complex state enum because we do not currently need one.

---

# 60. Message Lifecycle

```mermaid
stateDiagram-v2
    [*] --> USER_MESSAGE

    USER_MESSAGE --> STORED

    STORED --> FUTURE_RAG

    FUTURE_RAG --> ASSISTANT_MESSAGE

    ASSISTANT_MESSAGE --> CITED

    CITED --> STORED
```

Only the persistence foundation exists now.

---

# 61. Why No Separate Chat Table?

We already have:

```text
Conversation
Message
Citation
```

A separate `Chat` table would duplicate Conversation.

So:

```text
Conversation = chat session
```

---

# 62. Why Message Has No ownerId

Message ownership comes through:

```text
Message
 ↓
Conversation
 ↓
ownerId
```

Adding ownerId to every message would duplicate data unnecessarily.

Tenant protection happens when accessing the conversation.

---

# 63. Why Citation Has No ownerId

Same principle:

```text
Citation
 ↓
Message
 ↓
Conversation
 ↓
ownerId
```

And:

```text
Citation
 ↓
Chunk
 ↓
Version
 ↓
Document
```

The repository validates both sides when assistant citations are saved.

---

# 64. Future Evidence Path

A citation will eventually prove:

```text
Answer
 ↓
Citation
 ↓
Chunk
 ↓
Page
 ↓
Document Version
 ↓
Document
```

Diagram:

```mermaid
flowchart LR
    ANSWER[Assistant Answer]

    ANSWER --> CITATION[Citation]

    CITATION --> CHUNK[Chunk]

    CHUNK --> PAGE[PDF Page]

    CHUNK --> VERSION[Document Version]

    VERSION --> DOC[Document]
```

---

# 65. Product Requirement Connection

The assignment says:

> Wrong answer is worse than no answer.

This chat model supports that by making citations first-class.

Future answer:

```text
claim
+
evidence
+
page
```

rather than only:

```text
LLM text
```

---

# 66. Current System After This Phase

```text
Backend foundation                 ✅
PostgreSQL + pgvector             ✅
Authentication                    ✅
Tenant isolation                  ✅
Document lifecycle                ✅
Private signed upload design      ✅
Conversation lifecycle            ✅
User message persistence          ✅
Assistant persistence boundary    ✅
Citation-ready chat model         ✅
Cross-tenant conversation tests   ✅

PDF extraction                    ⏳
Chunk creation                    ⏳
Embeddings                        ⏳
Hybrid retrieval                  ⏳
Gemini answers                    ⏳
Frontend                          ⏳
Deployment                        ⏳
```

---

# 67. One-Screen Mental Model

```mermaid
flowchart TD
    AUTH[Authenticated User]

    AUTH --> DOC[Owned Document]

    DOC --> CONV[Conversation]

    CONV --> USERMSG[User Message]

    USERMSG --> FUTURE[Future RAG]

    FUTURE --> EVIDENCE[Active Version Evidence]

    EVIDENCE --> AI[Gemini]

    AI --> ASSIST[Assistant Message]

    ASSIST --> CITATIONS[Citations]

    CITATIONS --> CHUNKS[Document Chunks]
```

---

# 68. Main Rule

If you remember only one thing from this chapter:

> A conversation belongs to one authenticated user's document, user messages come from the client, assistant messages come only from trusted server logic, and future citations must point only to chunks from that document's active version.

---

# End of Chapter

**Next backend chapter:** `05_backend_security_and_failure_modes.md`

That chapter will be written together with the backend hardening work.