# 01 — Frontend Architecture

> **DocLens Engineering Book — Frontend Chapter 1**

This chapter documents the frontend foundation introduced in:

```text
feat: add frontend foundation and authentication
```

---

# 1. What This Phase Builds

The first frontend phase creates the application shell on top of the already-finished backend foundation.

```text
Next.js App Router
        ↓
Supabase Authentication
        ↓
Protected Application Shell
        ↓
TanStack Query
        ↓
Typed Backend API Client
        ↓
Express API
```

This phase deliberately does **not** implement document upload or chat yet.

Those workflows are built in the next frontend phases.

---

# 2. Frontend Technology Stack

DocLens frontend uses:

```text
Next.js 16
React
TypeScript strict mode
Tailwind CSS
shadcn/ui patterns
Lucide icons
Supabase Auth
@supabase/ssr
TanStack Query
React Hook Form
Zod
shared @doclens/contracts
```

---

# 3. High-Level Architecture

```mermaid
flowchart TD
    BROWSER[Browser]

    BROWSER --> NEXT[Next.js App Router]

    NEXT --> AUTH[Supabase Auth]

    NEXT --> QUERY[TanStack Query]

    QUERY --> CLIENT[Typed API Client]

    CLIENT --> TOKEN[Supabase Access Token]

    TOKEN --> API[Express API]

    API --> VERIFY[Supabase Token Verification]

    VERIFY --> TENANT[TenantContext]

    TENANT --> DB[(PostgreSQL)]
```

---

# 4. Repository Placement

The frontend lives in:

```text
apps/web
```

inside the existing pnpm monorepo.

```mermaid
flowchart TD
    ROOT[DocLens Monorepo]

    ROOT --> WEB[apps/web]
    ROOT --> API[apps/api]

    ROOT --> CONTRACTS[packages/contracts]
    ROOT --> DATABASE[packages/database]
    ROOT --> CONFIG[packages/tsconfig]
```

This keeps frontend and backend independently deployable while still sharing contracts and tooling.

---

# 5. Frontend Folder Structure

```text
apps/web/
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   ├── (protected)/
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── auth/
│   │   ├── dashboard/
│   │   ├── layout/
│   │   ├── providers/
│   │   └── ui/
│   ├── lib/
│   │   ├── api/
│   │   ├── env/
│   │   ├── queries/
│   │   ├── supabase/
│   │   └── validation/
│   └── proxy.ts
├── components.json
├── next.config.ts
├── package.json
└── tsconfig.json
```

---

# 6. Route Groups

Next.js route groups let DocLens organize pages without changing public URLs.

```text
(auth)
(protected)
```

Examples:

```text
src/app/(auth)/login/page.tsx
```

becomes:

```text
/login
```

while:

```text
src/app/(protected)/app/page.tsx
```

becomes:

```text
/app
```

---

# 7. Authentication Architecture

DocLens uses Supabase Auth.

```mermaid
sequenceDiagram
    participant U as User
    participant W as Next.js
    participant S as Supabase Auth

    U->>W: Enter email/password

    W->>S: signInWithPassword()

    S-->>W: Session cookies/tokens

    W-->>U: Redirect /app
```

The frontend does not implement its own password storage.

---

# 8. Cookie-Based SSR Session

Supabase's SSR package stores the authentication session in cookies.

This allows both:

```text
Browser Components
```

and:

```text
Server Components
```

to understand the user's authenticated state.

```mermaid
flowchart LR
    LOGIN[Login]

    LOGIN --> COOKIE[Supabase Session Cookie]

    COOKIE --> BROWSER[Browser Client]

    COOKIE --> SERVER[Server Component]

    COOKIE --> PROXY[Next Proxy]
```

---

# 9. Why Two Supabase Clients?

Next.js code runs in two environments.

### Browser client

Used for:

```text
sign in
sign up
sign out
read browser session
```

### Server client

Used for:

```text
protected layouts
server-side identity checks
future server-rendered user data
```

```mermaid
flowchart TD
    SUPABASE[Supabase Auth]

    BROWSER[Browser Client]
    SERVER[Server Client]

    BROWSER --> SUPABASE
    SERVER --> SUPABASE
```

---

# 10. Proxy Responsibility

Next.js 16 uses:

```text
proxy.ts
```

The DocLens Proxy refreshes cookie-backed Supabase authentication state.

```mermaid
flowchart TD
    REQUEST[Incoming Next Request]

    REQUEST --> PROXY[proxy.ts]

    PROXY --> CLAIMS[Supabase getClaims]

    CLAIMS --> REFRESH[Refresh Cookie if Needed]

    REFRESH --> ROUTE[Continue Request]
```

The Proxy is not the final authorization boundary.

---

# 11. Protected Layout Responsibility

The protected `/app` layout checks the user again.

```mermaid
flowchart TD
    APP[/app]

    APP --> CHECK[Supabase getUser]

    CHECK --> AUTH{Authenticated?}

    AUTH -->|No| LOGIN[/login]

    AUTH -->|Yes| SHELL[App Shell]
```

This gives an explicit server-side route boundary.

---

# 12. Why Proxy and Layout Both Exist

They solve different problems.

```text
Proxy
→ keeps session cookies fresh

Protected Layout
→ decides whether the route may render
```

Using Proxy as the only authorization layer would make route security harder to reason about.

---

# 13. Backend Authentication Is Still Authoritative

Frontend route protection improves UX but does not protect API data by itself.

Every backend request still goes through:

```text
Bearer token
     ↓
Express auth middleware
     ↓
Supabase verification
     ↓
TenantContext
     ↓
tenant-scoped repository
```

```mermaid
flowchart TD
    WEB[Frontend]

    WEB --> TOKEN[Bearer Access Token]

    TOKEN --> API[Express API]

    API --> VERIFY[Supabase Verify]

    VERIFY --> TENANT[TenantContext]

    TENANT --> DB[(Tenant Scoped Data)]
```

---

# 14. Frontend Never Sends ownerId

A crucial design rule:

```text
ownerId
```

does not come from browser state.

The browser sends:

```text
Authorization: Bearer <access token>
```

The backend obtains the trusted user ID from Supabase.

This prevents clients from choosing another tenant.

---

# 15. Typed API Client

The frontend uses one browser API boundary:

```text
lib/api/browser-client.ts
```

Responsibilities:

```text
read Supabase session
get access token
attach Authorization header
call Express API
parse error responses
validate successful responses
```

---

# 16. API Request Flow

```mermaid
sequenceDiagram
    participant C as React Component
    participant Q as TanStack Query
    participant A as API Client
    participant S as Supabase Session
    participant E as Express API

    C->>Q: Query data
    Q->>A: apiRequest()

    A->>S: Get access token
    S-->>A: JWT

    A->>E: Authorization: Bearer JWT

    E-->>A: JSON response

    A->>A: Validate with Zod
    A-->>Q: Typed result
    Q-->>C: Cached data
```

---

# 17. Shared Contracts

Frontend and backend share:

```text
@doclens/contracts
```

For example:

```text
authMeResponseSchema
```

is used to validate:

```text
GET /api/v1/auth/me
```

This reduces DTO drift.

```mermaid
flowchart LR
    CONTRACTS[Shared Zod Contract]

    CONTRACTS --> API[Backend]

    CONTRACTS --> WEB[Frontend]
```

---

# 18. Why Validate API Responses?

TypeScript types disappear at runtime.

A server response could still be malformed.

Therefore:

```text
fetch response
     ↓
Zod parse
     ↓
trusted typed object
```

If the backend contract changes unexpectedly, the frontend fails explicitly instead of silently accepting incompatible data.

---

# 19. TanStack Query Boundary

TanStack Query owns remote server state.

Examples later include:

```text
current user
document list
document detail
conversations
messages
```

It does not own every UI variable.

```text
remote server data
→ TanStack Query

form fields
→ React Hook Form

small component state
→ React useState
```

---

# 20. Why No Redux or Zustand?

The current product does not need a large global client store.

Server state already has a dedicated cache:

```text
TanStack Query
```

Authentication already has:

```text
Supabase
```

Form state has:

```text
React Hook Form
```

Adding Redux or Zustand here would duplicate responsibilities.

---

# 21. QueryClient Lifetime

The QueryClient is created once per browser provider instance.

```text
Root Layout
    ↓
QueryProvider
    ↓
QueryClient
    ↓
Entire App
```

This allows cached server state to survive component navigation.

---

# 22. Query Defaults

Current defaults:

```text
staleTime = 30 seconds
query retry = 1
mutation retry = 0
refetchOnWindowFocus = false
```

Mutation retries are disabled because automatically repeating a mutation could duplicate state-changing operations.

---

# 23. Authentication Form State

Authentication forms use:

```text
React Hook Form
+
Zod
```

Validation happens before Supabase receives the request.

```mermaid
flowchart LR
    INPUT[Email + Password]

    INPUT --> RHF[React Hook Form]

    RHF --> ZOD[Zod]

    ZOD -->|Invalid| FORM[Show Error]

    ZOD -->|Valid| AUTH[Supabase Auth]
```

---

# 24. Authentication Validation

Email must be valid.

Password must be:

```text
>= 8 characters
<= 128 characters
```

These frontend validations improve feedback.

Supabase remains responsible for final authentication enforcement.

---

# 25. Sign-Up Confirmation

Depending on Supabase project settings, signup can return:

```text
user + session
```

or:

```text
user + no session
```

When there is no session, DocLens tells the user to check their email rather than incorrectly assuming they are signed in.

---

# 26. Sign-Out Flow

```mermaid
sequenceDiagram
    participant U as User
    participant W as Web
    participant S as Supabase

    U->>W: Sign out

    W->>S: auth.signOut()

    S-->>W: Session cleared

    W-->>U: Redirect /login
```

---

# 27. shadcn/ui Architecture

shadcn/ui is used as source-owned UI primitives rather than a black-box component dependency.

Current primitives:

```text
Button
Card
Input
Label
```

They live directly in:

```text
src/components/ui
```

This means the project owns and can modify its UI implementation.

---

# 28. Tailwind Architecture

Tailwind handles layout and visual utility styling.

Shared design tokens live in:

```text
globals.css
```

Examples:

```text
background
foreground
primary
muted
border
destructive
```

Components consume those semantic tokens instead of embedding arbitrary colors everywhere.

---

# 29. App Shell

Authenticated users render inside:

```text
AppShell
```

Current shell contains:

```text
DocLens identity
current user email
sign-out action
document navigation
conversation placeholder
security note
```

Future document/chat phases extend the shell rather than rebuilding it.

---

# 30. Current Dashboard

The Phase 1 dashboard is intentionally minimal.

Its most important component is:

```text
Backend connection
```

which calls:

```text
GET /api/v1/auth/me
```

through:

```text
TanStack Query
+
typed API client
+
Bearer token
```

That acts as a vertical integration check.

---

# 31. Vertical Authentication Check

```mermaid
flowchart TD
    LOGIN[Supabase Login]

    LOGIN --> COOKIE[Session]

    COOKIE --> APP[Protected /app]

    APP --> QUERY[TanStack Query]

    QUERY --> CLIENT[API Client]

    CLIENT --> BEARER[Bearer JWT]

    BEARER --> EXPRESS[Express]

    EXPRESS --> SUPA[Supabase Verification]

    SUPA --> PROFILE[User Profile Sync]

    PROFILE --> RESPONSE[/auth/me Response]
```

A successful card means the frontend authentication path and backend authentication path agree.

---

# 32. Public Environment Variables

Frontend environment contains only:

```text
NEXT_PUBLIC_API_URL
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
```

These values are allowed to reach the browser.

---

# 33. Secrets That Must Never Reach the Frontend

Never expose:

```text
SUPABASE_SECRET_KEY
DATABASE_URL
DIRECT_DATABASE_URL
future GEMINI_API_KEY
```

These remain backend-only.

---

# 34. Frontend Environment Boundary

```mermaid
flowchart TD
    ENV[Environment]

    ENV --> PUBLIC[NEXT_PUBLIC_*]

    ENV --> SECRET[Server Secrets]

    PUBLIC --> BROWSER[Browser Bundle]

    SECRET --> API[Express API]

    SECRET -. never .-> BROWSER
```

---

# 35. Error Handling

The typed API client understands the backend's common error shape:

```text
code
message
requestId
details
```

This means future UI can display user-friendly errors while retaining `requestId` for debugging.

---

# 36. What Phase 1 Does Not Build

Not included yet:

```text
document upload UI
document list
document detail
replacement UI
delete confirmation
processing status
conversation list
message composer
assistant responses
citations
RAG
Gemini
```

This keeps the foundation independently verifiable.

---

# 37. Next Frontend Phase

Frontend Phase 2 adds:

```text
Document Workflows
```

including:

```text
document listing
signed PDF upload
upload progress
confirmation
document detail
replacement
delete
status rendering
```

That phase will produce:

```text
docs/frontend/02_document_workflows.md
```

---

# 38. Main Mental Model

```mermaid
flowchart TD
    USER[User]

    USER --> NEXT[Next.js]

    NEXT --> SUPABASE[Supabase Auth]

    SUPABASE --> SESSION[Cookie Session]

    SESSION --> PROTECTED[Protected App]

    PROTECTED --> QUERY[TanStack Query]

    QUERY --> API_CLIENT[Typed API Client]

    API_CLIENT --> EXPRESS[Express API]

    EXPRESS --> TENANT[Tenant Isolation]
```

The important rule is:

> The frontend manages authentication state and presentation, but the backend remains authoritative for identity, ownership, security and document access.

---

# End of Chapter

Next:

```text
02_document_workflows.md
```