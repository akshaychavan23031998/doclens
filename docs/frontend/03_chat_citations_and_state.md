# 03 — Chat, Citations and State

> **DocLens Engineering Book — Frontend Chapter 3**

This chapter documents the frontend conversation system introduced by:

```text
feat: add frontend conversation and chat workflows
```

## Purpose

Frontend Phase 3 completes the non-AI user interface.

The UI can now:

```text
create conversation
list conversations
open conversation
persist user messages
render message history
render assistant messages
render citations
delete conversations
```

Assistant generation itself is intentionally not implemented in this phase.

That belongs to the AI/RAG backend.

---

# 1. Conversation Boundary

Every DocLens conversation belongs to exactly one document.

```mermaid
flowchart TD
    D[Document]

    D --> C1[Conversation A]
    D --> C2[Conversation B]

    C1 --> M1[Messages]
    C2 --> M2[Messages]
```

This is not merely a UI decision.

It is a future RAG security boundary.

The retrieval pipeline can derive:

```text
tenant
+
conversation
+
document
+
active version
```

before searching chunks.

---

# 2. Frontend Routes

Conversation routes are:

```text
/app/conversations
/app/conversations/:conversationId
```

Document detail remains:

```text
/app/documents/:documentId
```

A user normally creates a new conversation from the document detail page.

---

# 3. Conversation Creation

Flow:

```mermaid
sequenceDiagram
    participant U as User
    participant W as Web
    participant API as Express API
    participant DB as PostgreSQL

    U->>W: Start conversation
    W->>API: POST /api/v1/conversations
    API->>DB: Verify tenant owns document
    API->>DB: Create conversation
    DB-->>API: Conversation summary
    API-->>W: 201
    W-->>U: Navigate to chat
```

The frontend sends:

```text
documentId
optional title
```

It never sends:

```text
ownerId
```

---

# 4. Shared Contract Correction

The create-conversation endpoint returns a conversation summary.

The frontend phase therefore added an explicit shared schema:

```text
createConversationResponseSchema
```

This prevents the frontend from incorrectly treating the creation response as a full conversation-detail payload.

The detail response contains messages.

The creation response does not.

---

# 5. Conversation Listing

The conversation list calls:

```text
GET /api/v1/conversations?page=1&limit=20
```

Each row displays:

```text
title
document name
document status
message count
updated time
```

Server state is cached with TanStack Query.

---

# 6. Conversation Query Keys

Conversation cache keys follow:

```text
conversations
conversations/list/page/limit
conversations/detail/id
```

This creates predictable cache invalidation after:

```text
create
send message
delete
```

---

# 7. Message History

The detail endpoint returns:

```text
conversation
document
messages[]
```

Messages contain:

```text
id
role
content
createdAt
citations[]
```

The frontend renders messages based on role.

---

# 8. User vs Assistant Rendering

```mermaid
flowchart LR
    MESSAGE[Message]

    MESSAGE --> ROLE{Role}

    ROLE -->|USER| USER[Right aligned user bubble]

    ROLE -->|ASSISTANT| AI[Assistant bubble]

    AI --> CITES[Citation list]
```

USER messages do not render citations.

ASSISTANT messages can render zero or more citations.

---

# 9. Message Composer

The current composer supports:

```text
maximum 4000 characters
Enter to send
Shift + Enter for newline
pending state
error state
character count
```

The same `MAX_CHAT_MESSAGE_LENGTH` constant is shared with the backend contracts.

---

# 10. Sending a Message

Current flow:

```mermaid
sequenceDiagram
    participant U as User
    participant W as Web
    participant API as API
    participant DB as PostgreSQL

    U->>W: Enter question
    W->>API: POST /conversations/:id/messages
    API->>DB: Persist USER message
    DB-->>API: Message
    API-->>W: Message DTO
    W->>W: Update TanStack Query cache
```

At this stage the endpoint only persists the USER message.

It does not call an AI model.

---

# 11. Why We Do Not Fake Assistant Responses

A UI placeholder could have generated fake local assistant text.

DocLens deliberately does not do that.

Wrong:

```text
User question
↓
frontend invents mock answer
```

Correct:

```text
User question
↓
persisted USER message
↓
future RAG pipeline
↓
grounded ASSISTANT response
```

This keeps the frontend honest about what the backend currently supports.

---

# 12. Future AI Flow

The next backend AI phase will extend message processing approximately like:

```mermaid
sequenceDiagram
    participant U as User
    participant W as Web
    participant API as API
    participant R as Retriever
    participant G as Gemini
    participant DB as DB

    U->>W: Question
    W->>API: Send question
    API->>DB: Save USER message

    API->>R: Retrieve evidence
    R-->>API: Chunks

    API->>G: Question + evidence
    G-->>API: Grounded answer

    API->>DB: Save ASSISTANT + citations
    API-->>W: Response
```

The current frontend structure is already compatible with that model.

---

# 13. Citation UI

Each citation contains:

```text
citation ID
chunk ID
quote
page number
```

The UI currently displays:

```text
Source N
Page X
quoted evidence
```

Example:

```text
Source 1 · Page 7

“Quarterly revenue increased by 18%...”
```

---

# 14. Why Citations Are First-Class UI

DocLens product quality depends on:

> wrong answer is worse than no answer.

Therefore assistant answers should never be treated as plain chat text alone.

The frontend treats citations as structured evidence.

```mermaid
flowchart TD
    ANSWER[Assistant Answer]

    ANSWER --> C1[Source 1]
    ANSWER --> C2[Source 2]

    C1 --> P1[Page]
    C1 --> Q1[Quote]

    C2 --> P2[Page]
    C2 --> Q2[Quote]
```

---

# 15. Citation Rendering Is Already Ready

Even though no public endpoint generates assistant messages yet, the backend conversation detail contract already supports them.

Therefore this frontend phase implements citation rendering now.

Once RAG persists an assistant message, the frontend does not need a new message component.

---

# 16. Citation Trust Boundary

The frontend renders citations returned by the trusted backend.

It does not allow the browser to create assistant citations.

The backend already has an internal assistant persistence path that validates citation chunks against:

```text
conversation document
+
active document version
```

This prevents stale or cross-document citations from being persisted.

---

# 17. Message Cache Update

After sending a USER message, the returned message is inserted into the current conversation cache.

```text
POST succeeds
↓
message returned
↓
detail cache updated
↓
list invalidated
```

This gives immediate UI feedback without requiring a complete refetch.

---

# 18. Duplicate Protection

Before appending the returned message to the cache, the frontend checks whether its message ID already exists.

This avoids accidental duplicate display if the cache was updated by another mechanism.

---

# 19. Conversation Title

A conversation may be created with an explicit title.

If no title is provided, the backend can derive one from the first user message.

The UI therefore supports nullable titles.

Fallback:

```text
conversation.title
??
document.name
```

---

# 20. Conversation Deletion

The UI can delete a conversation.

Flow:

```text
confirmation
↓
DELETE /api/v1/conversations/:id
↓
204
↓
remove detail cache
↓
invalidate list
↓
redirect
```

Database cascade relationships remove messages and citations.

---

# 21. Document Relationship

Conversation detail always exposes its source document.

The UI provides a direct link:

```text
conversation
→ document detail
```

This maintains context about what the user is chatting with.

---

# 22. Document Status in Chat

The conversation UI renders the document's lifecycle status.

Examples:

```text
UPLOADED
PROCESSING
READY
FAILED
```

This becomes especially useful once RAG is added.

For example, a future AI action can require:

```text
READY
+
activeVersionId
```

before answering.

---

# 23. Why Conversation Creation Is Allowed Before READY

The backend currently allows a conversation shell for documents that are not deleting/deleted.

This is intentional.

Conversation existence and AI answerability are separate concepts.

```text
conversation shell
≠
RAG-ready document
```

The future AI message-generation path will enforce stronger requirements.

---

# 24. Loading States

Conversation screens explicitly handle:

```text
loading list
loading detail
sending message
creating conversation
deleting conversation
```

This prevents ambiguous frozen UI.

---

# 25. Empty States

Two important empty states exist.

Conversation list:

```text
No conversations yet
→ open a document
→ start conversation
```

Conversation detail:

```text
No messages yet
→ ask first question
```

---

# 26. Error States

Query failures expose safe API error messages and retry actions.

Mutation failures stay near the action that caused them.

Examples:

```text
conversation creation error
message send error
conversation deletion error
```

---

# 27. Tenant Isolation

The browser cannot select another tenant.

Every conversation request includes only the authenticated Supabase token.

```mermaid
flowchart TD
    WEB[Frontend]

    WEB --> JWT[Bearer JWT]

    JWT --> API[Express]

    API --> USER[Verified User]

    USER --> TENANT[TenantContext]

    TENANT --> REPO[Tenant Scoped Repository]
```

Conversation IDs alone do not bypass ownership checks.

---

# 28. Cross-Document Boundary

A conversation belongs to one document.

The frontend does not allow switching the source document after conversation creation.

This prevents ambiguous context such as:

```text
Conversation starts with Document A
then silently changes to Document B
```

A new document should create a new conversation.

---

# 29. State Ownership

Frontend state responsibilities are:

```text
Remote API state
→ TanStack Query

Message textarea
→ React local state

Authentication
→ Supabase

Validation constants / schemas
→ shared contracts
```

No global Redux-style store is required.

---

# 30. No Optimistic Message Fabrication

DocLens does not create a fake temporary assistant answer.

The user message is inserted only after the backend confirms persistence.

This favors correctness over perceived speed.

---

# 31. Current Limitation

At the end of Frontend Phase 3:

```text
USER message persistence       ✅
ASSISTANT rendering            ✅
citation rendering             ✅
assistant generation           ❌
retrieval                      ❌
embeddings                     ❌
Gemini                         ❌
```

Those missing items are precisely the next AI/RAG phase.

---

# 32. Chat UI After RAG

The intended final chat experience is:

```mermaid
flowchart TD
    Q[User Question]

    Q --> USER[USER Message]

    USER --> WAIT[Answering State]

    WAIT --> ANSWER[ASSISTANT Message]

    ANSWER --> SOURCES[Citations]

    SOURCES --> PAGE[Page Numbers]
    SOURCES --> QUOTE[Evidence Quotes]
```

The current component model already supports the final two steps.

---

# 33. Frontend Phase Completion

The frontend now has:

```text
✅ authentication
✅ protected application shell
✅ typed API client
✅ TanStack Query
✅ document upload
✅ document listing
✅ document detail
✅ replacement workflow
✅ deletion workflow
✅ lifecycle status UI
✅ conversation listing
✅ conversation creation
✅ conversation detail
✅ user message composer
✅ message history
✅ assistant message layout
✅ citation layout
✅ chat empty/loading/error states
```

---

# 34. Frontend Documentation Set

```text
docs/frontend/
├── 01_frontend_architecture.md
├── 02_document_workflows.md
└── 03_chat_citations_and_state.md
```

After this chapter, the non-AI frontend foundation is complete.

---

# 35. Next Major Phase

The next phase is AI/RAG:

```text
PDF extraction
↓
layout-aware chunking
↓
embeddings
↓
pgvector indexing
↓
hybrid retrieval
↓
grounded Gemini answer
↓
citations
↓
abstention
```

That phase will use:

```text
docs/ai/
├── 01_rag_architecture.md
├── 02_pdf_extraction_and_chunking.md
├── 03_retrieval_grounding_and_citations.md
└── 04_ai_safety_evaluation_and_mistakes.md
```

# Main Mental Model

> The frontend is now complete enough to display the final RAG product, but it does not pretend that AI exists before the backend can generate grounded answers.