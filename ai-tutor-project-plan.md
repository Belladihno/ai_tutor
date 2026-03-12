# AI Tutoring Platform — Project Plan

## Overview

A production-ready backend API for an open learning platform. Anyone can sign up, browse courses, read content page by page, and get answers from an AI tutor that only responds based on the actual course material. Admins manage and curate all courses and content — ensuring quality from day one.

This is not a teacher-student marketplace. It is a curated learning platform where the content is always ready and anyone can start learning immediately. Think Khan Academy or Coursera, but API-first and AI-powered.

---

## Goals

- Let anyone sign up and start learning immediately — no waiting for a teacher to create content
- Admins curate all courses and upload content from three sources (manual text, web URL, PDF URL)
- Use RAG (Retrieval Augmented Generation) with semantic search to give students accurate, context-aware AI answers
- Personalise the course feed based on each user's learning level — high school, undergraduate, postgraduate, or professional
- Read content page by page using the chunk structure
- Cache AI responses with Redis to stay within free tier limits and speed up repeated questions
- Ship with Docker, structured logging, API versioning, and CI/CD — production ready from the start

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | NestJS |
| Language | TypeScript |
| Database | PostgreSQL |
| Vector Search | pgvector (PostgreSQL extension) |
| ORM | TypeORM |
| Authentication | JWT + Passport.js |
| AI Integration | Google Gemini API (Gemini 1.5 Flash) |
| Embeddings | Google Generative AI Embeddings |
| Web Scraping | axios + cheerio |
| PDF Extraction | pdf-parse |
| Caching | Redis (via ioredis) |
| Logging | Winston |
| API Docs | Swagger |
| Validation | class-validator |
| Rate Limiting | @nestjs/throttler |
| Containerisation | Docker + Docker Compose |
| CI/CD | GitHub Actions |
| Event System | @nestjs/event-emitter |
| CQRS | @nestjs/cqrs |

---

## Architectural Design

This project uses four complementary architectural patterns. Each one has a specific reason for being here — nothing is added for the sake of it.

---

### 1. Layered Architecture (The Foundation)

The entire project is built on a layered architecture — also called N-Tier Architecture. Every request flows through clearly defined layers and each layer only talks to the layer directly below it. No layer is skipped. No layer reaches into a layer it is not supposed to touch.

```
┌─────────────────────────────────────────────┐
│         Presentation Layer                  │
│   Controllers · Guards · Interceptors · DTOs│
├─────────────────────────────────────────────┤
│         Business Logic Layer                │
│              Services                       │
├─────────────────────────────────────────────┤
│         Data Access Layer                   │
│       Repositories · TypeORM Entities       │
├─────────────────────────────────────────────┤
│         Infrastructure Layer                │
│  Redis · Gemini API · Embeddings · Logger   │
└─────────────────────────────────────────────┘
```

**Presentation Layer** — receives HTTP requests, validates input via DTOs, runs guards, calls the service, and returns the response. Controllers are intentionally thin — they do no real work themselves.

**Business Logic Layer** — all meaningful work happens here. Services orchestrate operations, enforce rules, and coordinate between repositories and infrastructure. A service never formats an HTTP response and never writes raw SQL.

**Data Access Layer** — TypeORM repositories handle all database interactions. Services call repositories — they never write queries directly. This means database logic is centralised and swappable.

**Infrastructure Layer** — external integrations that support the application. Redis, Gemini API, Google Embeddings, Winston logging. These are wrapped in their own NestJS modules so the rest of the app never depends directly on a third-party SDK.

---

### 2. Modular Monolith (How the Code is Organised)

The project is deployed as a single application but the code is organised into fully self-contained feature modules. Each module owns its own controller, service, repository, and entities. Modules declare exactly what they need from other modules and what they expose.

This is the right choice for a first version because:
- It is far simpler to build, deploy, and debug than microservices
- The module boundaries are clean enough that individual modules could be extracted into separate services later if the platform scales
- One database, one deployment, one codebase — straightforward

**Current modules and their responsibilities:**

| Module | Responsibility |
|---|---|
| AuthModule | Registration, login, token management, password reset |
| UsersModule | Profile management, plan management, learning level |
| CoursesModule | Course CRUD, publishing, filtering, personalisation |
| CourseContentModule | Content ingestion, chunking, embedding on publish |
| IngestionModule | URL scraping, PDF extraction |
| EmbeddingsModule | Google embedding model calls |
| EnrollmentsModule | Enroll, unenroll, progress tracking |
| ReadingProgressModule | Page read tracking, progress percentage |
| ChatModule | Sessions, messages, RAG search, daily limit |
| AIModule | Gemini API calls, prompt building |
| CacheModule | Redis read/write, daily limit tracking |
| NotificationsModule | Create, fetch, mark as read |
| AdminModule | Platform and course analytics |
| LoggerModule | Winston structured logging |

Each module is independent. `ChatModule` does not import `CoursesModule` directly — it imports `EnrollmentsModule` to check enrollment and `AIModule` to call Gemini. Dependencies are explicit and minimal.

---

### 3. Event-Driven Pattern (For Cross-Module Side Effects)

Some operations trigger side effects in multiple modules. Without an event-driven approach, the service handling the original operation would need to directly call every other service that needs to react — creating tight coupling.

Instead, a service emits a named event and other services listen and react independently. The original service does not know or care what happens next.

**NestJS EventEmitter2** (`@nestjs/event-emitter`) handles this.

**Events in this project:**

`course.published`
- Emitted by: `CoursesService` when an admin publishes a course
- Handled by: `EmbeddingsService` (generate vectors for all chunks), `NotificationsService` (notify enrolled users and matching users)

`content.added`
- Emitted by: `CourseContentService` when new content is saved to a published course
- Handled by: `EmbeddingsService` (generate vectors for new chunks), `NotificationsService` (notify enrolled users)

`course.unpublished`
- Emitted by: `CoursesService` when a course is unpublished
- Handled by: `CourseContentService` (clear embedding vectors to save space)

`user.daily_limit_reached`
- Emitted by: `ChatService` when a free user hits their 5th question
- Handled by: `NotificationsService` (create upgrade prompt notification)

**Why this matters:** `CoursesService` stays clean — publishing a course is one operation. It emits an event and its job is done. Everything else happens in the background independently. Adding a new reaction to course publishing in the future means adding a new listener — not touching `CoursesService` at all.

---

### 4. CQRS — Command Query Responsibility Segregation (For the Chat Module)

CQRS separates write operations (commands) from read operations (queries). In most modules a simple service with repository calls is enough. But the chat module has two very different concerns:

**Commands (writes with side effects):**
- Ask a question → embed the question → run RAG search → call Gemini → save to database → save to cache → increment daily count → return response

**Queries (reads with no side effects):**
- Get all chat sessions → simple database read
- Get messages in a session → simple database read

Without CQRS these live in the same service and the service becomes large and hard to follow. With CQRS:
- `AskQuestionCommand` — handles the entire AI question pipeline
- `GetChatSessionsQuery` — handles fetching sessions
- `GetChatMessagesQuery` — handles fetching messages

**NestJS has a built-in `@nestjs/cqrs` package** for this. Commands and queries become their own classes with dedicated handlers. The controller calls a command bus or query bus and the right handler runs.

This pattern is applied only to the Chat module — the only module complex enough to justify it. Everywhere else a standard service is the right choice.

---

### How All Four Patterns Work Together in One Request

Here is the full flow of a student asking an AI question — showing every layer and pattern in action:

```
POST /api/v1/chat/sessions/:id/messages
        ↓
[Presentation Layer]
Rate Limiter → JWT Guard → Plan Guard → Enrollment Guard
        ↓
ChatController (thin — just calls the command bus)
        ↓
[CQRS]
AskQuestionCommand dispatched to AskQuestionHandler
        ↓
[Business Logic Layer]
AskQuestionHandler (service logic):
  1. Check Redis cache → cache hit? return immediately
  2. Call EmbeddingsService → embed the question
  3. Call CourseContentRepository → pgvector similarity search
  4. Build prompt with top 5 chunks
  5. Call AIService → Gemini API
  6. Save answer to Redis (CacheModule)
  7. Save message pair to DB (ChatMessageRepository)
  8. Increment daily count in Redis (CacheModule)
        ↓
[Data Access Layer]
CourseContentRepository · ChatMessageRepository
        ↓
[Infrastructure Layer]
Redis · Gemini API · Google Embeddings
        ↓
[Presentation Layer]
ClassSerializerInterceptor strips sensitive fields
        ↓
HTTP Response → student receives AI answer
```

---

### Design Patterns Summary

| Pattern | Where Applied | Why |
|---|---|---|
| Layered Architecture | Entire project | Clear separation of concerns, every layer has one job |
| Modular Monolith | Code organisation | Simple to deploy, clean boundaries, scalable later |
| Event-Driven | Course publishing, content ingestion, notifications, daily limit | Decouples side effects from the original operation |
| CQRS | Chat module only | Separates complex write pipeline from simple reads |

---



There are three roles in the system.

**Admin** — the only role that can create and manage courses, upload content, and access platform analytics. This is the platform team.

**Pro User** — a paying user. Can browse all courses, enroll, read content, and ask the AI unlimited questions per day.

**Free User** — anyone who signs up for free. Can browse and read all content but is limited to 5 AI questions per day. Can upgrade to Pro at any time.

---

## User Plans

The `plan` field on the User model controls AI access limits.

| Plan | AI Questions Per Day | Content Access |
|---|---|---|
| free | 5 | Full |
| pro | Unlimited | Full |
| admin | Unlimited | Full + Management |

When a free user hits their daily limit, the API returns a `429 Too Many Requests` response with a message prompting them to upgrade. The daily count resets at midnight UTC and is tracked in Redis (not the database) for speed.

---

## Database Models

### User
- id
- name
- email
- password (hashed)
- role (admin | user)
- plan (free | pro)
- learningLevel (high_school | undergraduate | postgraduate | professional) — set at registration, updatable anytime from profile
- dailyAiQuestionCount (tracked in Redis, not here)
- createdAt

### Course
- id
- title
- description
- category (science | technology | mathematics | business | arts_humanities | languages)
- level (high_school | undergraduate | postgraduate | professional)
- coverImageUrl (nullable)
- isPublished (boolean — admin can draft before publishing)
- createdBy (FK → User, admin only)
- createdAt
- updatedAt

### CourseContent
- id
- courseId (FK → Course)
- title
- body (extracted and cleaned text)
- embedding (vector — stores the semantic meaning of the chunk for RAG search)
- sourceType (manual | url | pdf)
- sourceUrl (original link, nullable)
- chunkIndex (position of this chunk within its source)
- totalChunks (how many chunks the source was split into)
- createdAt

### Enrollment
- id
- userId (FK → User)
- courseId (FK → Course)
- progressPercentage (updated as user reads pages)
- enrolledAt

### ReadingProgress
- id
- userId (FK → User)
- contentId (FK → CourseContent)
- chunkIndex (which page they read)
- readAt

### ChatSession
- id
- userId (FK → User)
- courseId (FK → Course)
- createdAt

### ChatMessage
- id
- sessionId (FK → ChatSession)
- role (user | assistant)
- content
- createdAt

### Notification
- id
- userId (FK → User)
- message
- isRead (boolean)
- createdAt

---

## Content Ingestion — The Three Source Types

All content is uploaded by admins only. The request payload tells the API which source type to use.

### Source Type 1 — Manual Text

Admin writes or pastes text directly. The API chunks it and generates embeddings for each chunk before saving.

```json
{
  "title": "Introduction to Cells",
  "sourceType": "manual",
  "body": "A cell is the basic unit of life..."
}
```

### Source Type 2 — Web URL

Admin provides a link to any public webpage. The API fetches, strips HTML, chunks the text, generates embeddings, and saves everything.

```json
{
  "title": "Photosynthesis Overview",
  "sourceType": "url",
  "sourceUrl": "https://en.wikipedia.org/wiki/Photosynthesis"
}
```

What happens:
1. axios fetches the raw HTML
2. cheerio strips tags and extracts clean readable text
3. Text is chunked into 1000-word segments
4. Each chunk is sent to Google's embedding model to generate a vector
5. Chunk + vector saved to the database

### Source Type 3 — PDF URL

Admin provides a URL to a free PDF (OpenStax, research paper, open-access textbook). The API downloads, extracts, chunks, embeds, and saves.

```json
{
  "title": "Biology Textbook — Chapter 3",
  "sourceType": "pdf",
  "sourceUrl": "https://openstax.org/books/biology-2e/pages/1-introduction"
}
```

What happens:
1. axios downloads the PDF as a buffer
2. pdf-parse extracts all plain text
3. Text is chunked into 1000-word segments
4. Each chunk is embedded and saved with chunkIndex and totalChunks

---

## Chunking Logic

Content is split into 1000-word chunks before saving. Each chunk becomes one row in the CourseContent table and one page of reading for the student.

- `chunkIndex` tracks the order (0, 1, 2...) so pages are served in the correct sequence
- `totalChunks` tells the client how many pages exist so it can render pagination
- Each chunk gets its own embedding vector for RAG search

---

## RAG — How Semantic Search Works

RAG (Retrieval Augmented Generation) is what makes the AI answers accurate and relevant. Instead of matching keywords, it matches *meaning*.

### Step 1 — Generate embeddings on save
When a chunk is saved, it is sent to Google's embedding model which returns a vector — a list of numbers representing the semantic meaning of that text. This vector is stored in the `embedding` column using pgvector.

### Step 2 — Embed the student's question
When a student asks a question, the same embedding model converts the question into a vector.

### Step 3 — Similarity search
pgvector compares the question vector against all chunk vectors for that course and returns the top 5 most semantically similar chunks. This works even when the words are completely different — "how do plants make food" correctly matches chunks about "photosynthesis" because the meanings are similar.

### Step 4 — Build the prompt
The 5 most relevant chunks are inserted into the AI prompt as context. The AI answers based only on those chunks.

This is how real AI products work. It is far more powerful than keyword matching.

---

## Database Strategy

This section covers how the database is managed, protected, and kept performant as the platform grows.

---

### Migrations — The Only Safe Way to Change the Schema

TypeORM has a `synchronize: true` setting that automatically updates the database schema when your code changes. It feels convenient in early development but it is dangerous in production — it can silently drop columns or tables if you rename something.

The correct approach is migrations. A migration is a TypeScript file that describes exactly what change to make to the database. Every schema change goes through a migration file that is committed to Git alongside the code that needs it.

**The rules:**
- `synchronize: true` is allowed only in local development
- `synchronize: false` always in staging and production
- Every column addition, table creation, index, or rename goes through a migration file
- Migrations run in order — they are numbered and never edited after they run
- Rolling back a bad migration is done by writing a new "down" migration, not editing the original

This means every environment — local, staging, production — always runs the exact same migrations in the exact same order. The database state is always predictable.

---

### Indexes — Making Queries Fast

Without indexes PostgreSQL reads every row in a table to find what you need. With indexes it jumps directly to the right rows. As data grows, missing indexes are the most common reason a backend starts feeling slow.

**Every foreign key must be indexed.** TypeORM does not always do this automatically.

**Every column used in a WHERE clause, filter, or ORDER BY must be indexed.**

Indexes to create in this project:

| Table | Column | Reason |
|---|---|---|
| CourseContent | courseId | Fetch chunks by course constantly |
| CourseContent | chunkIndex | Used for page-by-page reading order |
| Course | level | Personalisation and level filter |
| Course | category | Category filter |
| Course | isPublished | Every course query filters by this |
| Enrollment | userId | Look up a user's enrollments on every request |
| Enrollment | courseId | Check enrollment before every AI chat |
| ChatSession | userId | Fetch a user's sessions |
| ChatMessage | sessionId | Fetch all messages in a session |
| Notification | userId | Fetch a user's notifications |
| Notification | isRead | Filter unread notifications |
| ReadingProgress | userId + contentId | Composite index — check if a page was read |

**pgvector index — critical for performance:**
The `embedding` column needs a special vector index. Without it pgvector does a full scan of every vector on every AI question — fast with 100 chunks, very slow with 100,000. Use an HNSW index which gives fast approximate nearest-neighbour search:

```sql
CREATE INDEX ON course_content USING hnsw (embedding vector_cosine_ops);
```

This index is created in a migration file, not manually.

---

### Transactions — Operations That Must Succeed or Fail Together

A transaction wraps multiple database operations so they either all succeed or all roll back. This prevents partial writes leaving the database in a broken state.

**Where transactions are required in this project:**

**Enrollment** — create the Enrollment row AND create a ReadingProgress seed record at the same time. If one fails, neither is saved. A user should never be enrolled with no progress record or have a progress record with no enrollment.

**Content ingestion** — save the chunk text AND the embedding vector together. If the embedding API call fails after the text is saved, the chunk should not exist in the database with an empty vector. The whole operation rolls back and the admin sees a clear error.

**Chat message** — save the user's question AND the AI answer as a pair in the same transaction. A question with no answer or an answer with no question should never exist in the database.

**Bulk notifications** — when new content is added and the API creates notifications for hundreds of enrolled users, all notification rows are created in a single transaction. Either all users are notified or none are — no partial notification runs.

**Unenrollment** — delete the Enrollment row AND delete all ReadingProgress rows for that user and course at the same time.

---

### Soft Deletes — Never Permanently Delete Important Data

Instead of deleting rows, a `deletedAt` timestamp column is added to sensitive tables. When something is "deleted", the column is set to the current timestamp. All queries automatically filter out rows where `deletedAt` is not null.

TypeORM supports this natively with `@DeleteDateColumn()`.

**Tables that use soft deletes:**

- `User` — a deleted user account can be recovered by an admin
- `Course` — a deleted course and all its content can be restored if removed by mistake
- `Enrollment` — preserves enrollment history even after a user unenrolls
- `CourseContent` — content can be restored if an admin deletes the wrong chunk

**Tables that use hard deletes (permanent):**
- `ChatMessage` — if a user deletes a session, messages are gone permanently
- `Notification` — read notifications can be cleared permanently
- `ReadingProgress` — cleared when unenrolling, no need to keep

---

### Constraints — Database-Level Validation

Application code can have bugs. Database constraints are the last line of defence — the database itself rejects invalid data even if the application sends it.

**Constraints to enforce:**

- `NOT NULL` on every column that must always have a value (name, email, role, plan, level, category, body, chunkIndex)
- `UNIQUE` on `User.email` — two accounts can never share the same email
- `UNIQUE` on `Enrollment (userId, courseId)` — a user can never be enrolled in the same course twice
- `FOREIGN KEY` on every FK column with `ON DELETE CASCADE` where appropriate — deleting a Course cascades to delete its CourseContent, Enrollment, and ChatSession rows automatically
- `CHECK` constraints on all enum columns — `role` can only be `admin` or `user`, `plan` can only be `free` or `pro`, `level` can only be one of the four valid values, `category` can only be one of the six valid values
- `DEFAULT` values where sensible — `plan` defaults to `free`, `isPublished` defaults to `false`, `isRead` defaults to `false`

---

### Backups — Protecting Against Data Loss

**Automated daily backups:**
Full database backup once every 24 hours. If the database is hosted on Supabase, Railway, or Render, automated backups are available in their settings and should be turned on from day one.

**Point-in-time recovery:**
Most managed PostgreSQL providers support point-in-time recovery — the ability to restore the database to any specific minute in the past. This is the most powerful form of backup and covers scenarios like "a bug deleted the wrong rows at 2:47pm — restore to 2:46pm."

**Backup retention:**
Keep at least 7 days of backups. This means if a problem is discovered days after it happened, you still have a clean copy to restore from.

**What backups protect against:**
- Accidental data deletion by admins
- Application bugs that corrupt data
- Infrastructure failures (server crash, disk failure)
- Security incidents

**What backups do NOT protect against:**
- Bugs that write bad data silently over weeks — the backup also has bad data. This is why constraints and validation matter.

---

### Storage — Will the Database Get Heavy?

Realistic storage estimates per unit of content:

| Item | Approximate Size |
|---|---|
| 1000-word text chunk | 6–8 KB |
| Google embedding vector (768 dimensions) | 3 KB |
| One chunk with embedding | ~10 KB |
| Full 300-page textbook (150 chunks) | ~1.5 MB |
| 100 full textbooks | ~150 MB |
| 600 full textbooks | ~1 GB |

PostgreSQL handles single-digit gigabytes comfortably on a basic server. The embedding vectors in pgvector are the heaviest part — plain text is cheap, vectors add up faster.

**Practical storage rules for this project:**

Rule 1 — Keep chunk size at 1000 words. Smaller chunks mean more rows and more vectors. Larger chunks mean less precise RAG search. 1000 words is the right balance.

Rule 2 — Only store embeddings for published courses. Draft courses do not need vectors yet. Generate embeddings at publish time, not at upload time.

Rule 3 — If a course is unpublished or deleted (soft delete), the embedding vectors can be cleared from the `embedding` column to save space. The text body is kept. Vectors can be regenerated from the text whenever the course is republished.

Rule 4 — Monitor table sizes in production. PostgreSQL has built-in commands to check table and index sizes. Set a reminder to check monthly once the platform has real content.

**When to consider upgrading:**
pgvector works well up to several million vectors on a standard server. Only consider moving to a dedicated vector database like Pinecone or Qdrant if you exceed 10 million chunks — which represents tens of thousands of full textbooks. That is very far away.

**Recommended hosting for this project:**
Supabase — free tier includes PostgreSQL with pgvector already enabled, automated backups, and a generous storage allowance. No setup needed for pgvector.

---

All routes are prefixed with `/api/v1/`.

### Auth
| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | /api/v1/auth/register | Register a new user | Public |
| POST | /api/v1/auth/login | Login and receive access + refresh tokens | Public |
| POST | /api/v1/auth/refresh | Get a new access token using refresh token | Public |
| POST | /api/v1/auth/logout | Invalidate refresh token | Private |
| POST | /api/v1/auth/forgot-password | Request a password reset email | Public |
| POST | /api/v1/auth/reset-password | Reset password with time-limited token | Public |
| GET | /api/v1/auth/me | Get current logged-in user | Private |

### Users
| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | /api/v1/users/me | Get current user profile | Any user |
| PATCH | /api/v1/users/me | Update profile (name, learningLevel) | Any user |
| PATCH | /api/v1/users/me/plan | Upgrade or downgrade plan | Any user |

### Courses
| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | /api/v1/courses | Create a new course | Admin |
| GET | /api/v1/courses | Get all published courses (?enrolled=true/false) | Any user |
| GET | /api/v1/courses/:id | Get a single course | Any user |
| PATCH | /api/v1/courses/:id | Update a course | Admin |
| PATCH | /api/v1/courses/:id/publish | Publish or unpublish a course | Admin |
| DELETE | /api/v1/courses/:id | Delete a course | Admin |

**Query filters on `GET /api/v1/courses`:**
- No filter — returns all published courses, personalised by the user's learningLevel by default (matching level shown first)
- `?enrolled=false` — courses the user has not enrolled in (browse page)
- `?enrolled=true` — courses the user is currently enrolled in (my courses page)
- `?level=undergraduate` — filter by level
- `?category=science` — filter by category
- `?level=undergraduate&category=science` — combine both filters

**Personalisation behaviour:** When a user hits `GET /api/v1/courses` with no filters, the API reads their `learningLevel` from their profile and ranks courses matching their level first. Courses from other levels still appear below — it is a soft personalisation, not a hard restriction. Users can always browse everything.

### Course Content
| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | /api/v1/courses/:id/content | Add content (manual, url, or pdf) | Admin |
| GET | /api/v1/courses/:id/content | Get all content blocks for a course | Any user |
| GET | /api/v1/courses/:id/content/:contentId/read?page=1 | Read content page by page | Enrolled user |
| PATCH | /api/v1/courses/:id/content/:contentId | Update a content block | Admin |
| DELETE | /api/v1/courses/:id/content/:contentId | Delete a content block | Admin |

### Enrollments
| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | /api/v1/enrollments | Enroll in a course | Any user |
| GET | /api/v1/enrollments/my | Get enrolled courses with progress | Any user |
| DELETE | /api/v1/enrollments/:id | Unenroll from a course | Any user |

### AI Chat
| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | /api/v1/chat/sessions | Start a new chat session | Enrolled user |
| POST | /api/v1/chat/sessions/:id/messages | Ask a question, get AI answer | Enrolled user |
| POST | /api/v1/chat/sessions/:id/highlight | Explain a highlighted piece of text | Enrolled user |
| GET | /api/v1/chat/sessions | Get all of the user's chat sessions | Any user |
| GET | /api/v1/chat/sessions/:id | Get all messages in a session | Any user |
| DELETE | /api/v1/chat/sessions/:id | Delete a chat session | Any user |

### Notifications
| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | /api/v1/notifications | Get all notifications, unread first | Any user |
| PATCH | /api/v1/notifications/:id/read | Mark one notification as read | Any user |
| PATCH | /api/v1/notifications/read-all | Mark all notifications as read | Any user |

**How notifications work**

This is an inbox system, not live push. When something important happens, the API automatically creates a row in the Notification table for the relevant user. The user fetches their notifications on demand — like checking an inbox. Each notification has an `isRead` boolean so the frontend knows which ones to highlight.

**What triggers a notification:**

Trigger 1 — New content added to an enrolled course. When an admin adds content to a course, every user enrolled in that course gets a notification: *"New content added to [Course Title] — [Content Title] is now available."* This runs as a background task after the content is saved so it does not slow down the admin's request.

Trigger 2 — New course matching user interests published. When an admin publishes a new course, the API finds all users whose `learningLevel` and preferred categories match that course and creates a notification for each of them: *"A new [level] course in [category] has been added — check it out."*

Trigger 3 — Daily AI limit reached. When a free user sends their 5th AI question for the day, a notification is created: *"You've reached your daily question limit. Upgrade to Pro for unlimited questions."*

**What notifications are NOT:**
This is not a WebSocket live push system. Users only see new notifications when they make a request to the notifications endpoint. Live push is listed as a future feature.

### Admin Analytics
| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | /api/v1/admin/analytics | Platform overview stats | Admin |
| GET | /api/v1/admin/courses/:id/analytics | Per-course stats | Admin |

---

## Full User Journey

1. User signs up → `POST /api/v1/auth/register` (sets name, email, password, and learningLevel)
2. Feed is immediately personalised to their level
3. Browse courses → `GET /api/v1/courses` (their level shown first by default)
4. Filter by subject → `GET /api/v1/courses?category=science`
5. Filter by both → `GET /api/v1/courses?level=undergraduate&category=science`
6. Preview a course → `GET /api/v1/courses/:id`
7. Enroll → `POST /api/v1/enrollments`
8. See my courses → `GET /api/v1/courses?enrolled=true`
9. Browse content blocks in a course → `GET /api/v1/courses/:id/content`
10. Read page by page → `GET /api/v1/courses/:id/content/:contentId/read?page=1`
11. Move to next page → same endpoint with `?page=2`, `?page=3` and so on
12. Start a chat session → `POST /api/v1/chat/sessions`
13. Ask the AI a question → `POST /api/v1/chat/sessions/:id/messages`
14. Highlight a confusing line → `POST /api/v1/chat/sessions/:id/highlight` *(future feature)*
15. Hit daily limit on free plan → upgrade to Pro via `PATCH /api/v1/users/me/plan`
16. Review past chat sessions → `GET /api/v1/chat/sessions/:id`
17. Get notified when new content is added → `GET /api/v1/notifications`
18. Update learning level anytime → `PATCH /api/v1/users/me`

---

## Core Feature — How the AI Chat Works

1. User sends a question to `POST /api/v1/chat/sessions/:id/messages`
2. API checks if user is on free plan and has exceeded 5 questions today (tracked in Redis) — if yes, return 429
3. API builds a cache key: `ai_cache:{courseId}:{normalised_question}`
4. Redis is checked — if cached answer exists, return it immediately
5. If no cache hit — embed the question using Google's embedding model
6. pgvector similarity search finds the top 5 most semantically relevant chunks for that course
7. Prompt is built:

```
You are a tutor. Only answer questions based on the course content below.
If the answer is not in the content, say "I don't have information on that in this course."

Course Content:
[top 5 relevant chunks]

Student's Question:
[the user's message]
```

8. Prompt is sent to Gemini 1.5 Flash
9. Answer is saved to Redis with 24-hour expiry
10. Answer is saved to the database as a ChatMessage
11. Daily question count is incremented in Redis for free users
12. Answer is returned to the user

---

## Caching Strategy

**Why Redis:** Gemini's free tier allows 15 requests per minute. Without caching, a small group of users asking similar questions would hit this limit quickly. Redis acts as a buffer — common questions are served instantly from cache without any AI call.

**Cache key format:** `ai_cache:{courseId}:{normalised_question}` — the question is lowercased and trimmed so minor variations do not create duplicate entries.

**Cache expiry:** 24 hours, after which the next request fetches a fresh answer from the AI.

**Daily question tracking:** Free user daily counts are stored as `daily_limit:{userId}:{date}` in Redis with a TTL that expires at midnight UTC. Fast, cheap, and does not pollute the database.

---

## Security

### 1. Authentication — Access Token and Refresh Token

A single long-lived JWT is not safe enough for a production app. The correct approach is two tokens working together.

**Access token** — short-lived (15 minutes). Sent with every API request in the Authorization header. If stolen, it expires quickly and limits damage.

**Refresh token** — long-lived (7 days). Used only to get a new access token when the current one expires. Stored in the database (hashed, never plain text) so it can be invalidated at any time.

**Token flow:**
1. User logs in → receives both an access token and a refresh token
2. Client uses the access token for all requests
3. When the access token expires, client sends the refresh token to `POST /api/v1/auth/refresh`
4. API validates the refresh token against the database, issues a new access token
5. On logout, the refresh token is deleted from the database — user is logged out everywhere

**New endpoints needed:**

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | /api/v1/auth/refresh | Get a new access token using a refresh token | Public |
| POST | /api/v1/auth/logout | Invalidate the refresh token | Private |
| POST | /api/v1/auth/forgot-password | Request a password reset email | Public |
| POST | /api/v1/auth/reset-password | Reset password using a time-limited token | Public |

**New fields on User model:**
- `refreshTokenHash` — hashed refresh token, nullable (null when logged out)
- `passwordResetToken` — hashed reset token, nullable
- `passwordResetExpiresAt` — timestamp, reset tokens expire after 15 minutes and are single-use

---

### 2. Password Security

- Passwords hashed with bcrypt at cost factor 12 before storing
- Plain text passwords are never logged, stored, or returned in any response
- Password reset flow: user requests reset → API generates a random token → token is hashed and saved to database with a 15-minute expiry → user uses the token once to set a new password → token is deleted immediately after use
- Minimum password length of 8 characters enforced at the DTO level with class-validator

---

### 3. Authorization — Guard Every Route

Authentication proves who you are. Authorization proves what you are allowed to do. Every protected route has both.

**JWT Guard** — applied globally. All routes require a valid access token unless explicitly marked public (register, login, refresh, forgot-password, reset-password).

**Roles Guard** — checks `user.role` on admin-only routes. Any non-admin hitting an admin route gets a `403 Forbidden`.

**Ownership Guard** — users can only access their own data. A user fetching `/chat/sessions/:id` gets a `403` if that session belongs to someone else. This is enforced in the service layer, not just the controller.

**Authenticated user ID handling** — always resolve the user id via `requireAuthenticatedUserId` (never `String(user.sub ?? user.id ?? '')`). This fails fast with `401` if the token payload is missing an id and avoids silent/unsafe fallbacks.

**Enrollment Guard** — reading course content or starting a chat session requires an active enrollment record. Checked before every relevant operation.

**Plan Guard** — free users hitting the AI chat endpoint get their daily count checked before the request proceeds. At 5 questions the request is blocked with a `429 Too Many Requests`.

---

### 4. Input Validation and Sanitisation

Every piece of data entering the API is validated before it touches the database.

**DTO validation** with class-validator on every endpoint — wrong types, missing fields, and invalid formats are rejected at the controller level before reaching the service.

**Text sanitisation** — all user-submitted text fields (course titles, descriptions, chat messages) are stripped of HTML tags before saving. This prevents stored XSS attacks where malicious script tags could be injected into content.

**URL validation in the ingestion service** — before fetching any URL provided by an admin, the ingestion service validates it strictly:
- Only `http` and `https` schemes are allowed
- Private IP ranges are blocked: `10.x.x.x`, `172.16.x.x`, `192.168.x.x`, `127.0.0.1`
- `localhost` and internal hostnames are blocked
- A request timeout of 10 seconds is enforced so a slow URL cannot hang the server

This prevents SSRF (Server Side Request Forgery) — an attack where someone tricks your server into fetching internal resources or cloud metadata endpoints.

---

### 5. Rate Limiting — Per Route Limits

`@nestjs/throttler` is configured with different limits per route. A single global limit is not enough — the login endpoint needs to be much stricter than a general read endpoint.

| Route | Limit | Reason |
|---|---|---|
| POST /auth/login | 5 per minute per IP | Brute force protection |
| POST /auth/register | 10 per minute per IP | Spam account protection |
| POST /auth/forgot-password | 3 per minute per IP | Prevent email spam |
| POST /chat/sessions/:id/messages | 10 per minute per user | AI abuse protection |
| All other routes | 60 per minute per user | General protection |

If a limit is exceeded the API returns `429 Too Many Requests` with a `Retry-After` header telling the client when to try again.

---

### 6. HTTP Security Headers — Helmet

The `helmet` package sets a set of secure HTTP response headers automatically on every response. It protects against clickjacking, MIME sniffing, and other common browser-based attacks with a single line of setup.

```bash
npm install helmet
```

Applied globally in `main.ts` before any routes are registered.

---

### 7. CORS — Control Who Can Call the API

Cross-Origin Resource Sharing is configured in NestJS to control which frontend domains are allowed to make requests to the API.

- **Development** — allow all origins for local testing
- **Production** — whitelist only the actual frontend domain. All other origins are blocked with a `403`.

This prevents malicious websites from making requests to your API on behalf of a logged-in user.

---

### 8. Environment Variables — Never Hardcode Secrets

- All secrets live in `.env` files — JWT secret, Gemini API key, database credentials, Redis credentials
- `.env` is always in `.gitignore` — never committed to Git under any circumstance
- A `.env.example` file is committed with all variable names but no values so other developers know what to fill in
- In production, secrets are set as environment variables directly on the hosting platform (Supabase, Railway, Render) — never in the codebase

---

### 9. SQL Injection Protection

TypeORM's repository methods and query builder use parameterised queries by default. This means user input is never directly concatenated into SQL — the database driver handles escaping automatically.

The one rule to follow: never write raw SQL using string concatenation with user input. Always use TypeORM's built-in methods or named parameters in raw queries.

---

### 10. Sensitive Data in Responses

TypeORM entities should never return sensitive fields to the API consumer. Use `@Exclude()` from `class-transformer` on:
- `password`
- `refreshTokenHash`
- `passwordResetToken`
- `passwordResetExpiresAt`

Apply `ClassSerializerInterceptor` globally in `main.ts` so these fields are automatically stripped from every response without needing to remember to do it per endpoint.

---

### Security Checklist Summary

| Layer | What is implemented |
|---|---|
| Authentication | Access token (15min) + refresh token (7 days), tokens hashed in DB |
| Password | bcrypt cost 12, reset flow with 15-min single-use tokens |
| Authorization | JWT guard, roles guard, ownership guard, enrollment guard, plan guard |
| Input | class-validator DTOs, HTML sanitisation, URL validation, SSRF protection |
| Rate limiting | Per-route limits, strictest on login and AI chat |
| Headers | Helmet for secure HTTP headers |
| CORS | Whitelisted frontend domain in production |
| Secrets | Environment variables only, never in codebase |
| SQL | Parameterised queries via TypeORM |
| Responses | Sensitive fields excluded globally via class-transformer |

---

## Database Strategy

### Migrations — Never Use synchronize: true in Production

TypeORM's `synchronize: true` automatically updates your schema when your code changes. It feels convenient in development but is dangerous in production — it can silently drop columns or tables if you rename something.

The correct approach is migrations. A migration is a versioned file that describes exactly what changes to make to the database. Every schema change — creating a table, adding a column, adding an index — goes through a migration file that is committed to Git.

Rules:
- Use `synchronize: true` only in development
- All production schema changes go through migration files
- Migrations run in order and are never edited after they are committed
- Every environment (local, staging, production) runs the exact same migrations

TypeORM generates migration files automatically when you change an entity. You review the file, commit it, and run it. If something goes wrong, you run the down migration to roll back.

---

### Indexes — Required for Performance

Without indexes, PostgreSQL scans every row in a table to find what you need. At small scale this is fine. At real scale it crawls. Indexes are added at migration time, not as an afterthought.

**Standard indexes (all foreign keys and filter columns):**

| Table | Column | Reason |
|---|---|---|
| CourseContent | courseId | Chunks are fetched by course on every AI call |
| CourseContent | chunkIndex | Used for page-by-page reading |
| Course | level | Used for personalisation and filtering |
| Course | category | Used for filtering |
| Course | isPublished | Every course query filters by this |
| Enrollment | userId | User's enrolled courses fetched constantly |
| Enrollment | courseId | Enrollment check before every AI chat |
| ChatSession | userId | Fetching a user's sessions |
| ChatMessage | sessionId | Fetching all messages in a session |
| Notification | userId | Fetching a user's notifications |
| Notification | isRead | Filtering unread notifications |
| User | email | Login lookup, must be unique |

**Vector index for pgvector:**
The `embedding` column on CourseContent needs a special HNSW index. Without it, pgvector does a full scan of every vector on every AI question — very slow at scale. The HNSW index makes similarity search fast even with millions of chunks.

```sql
CREATE INDEX ON course_content USING hnsw (embedding vector_cosine_ops);
```

This index is created in a migration file, not manually.

---

### Transactions — For Operations That Must Succeed or Fail Together

A transaction wraps multiple database operations into one. If any step fails, everything rolls back to the state before the transaction started. No partial writes, no corrupted data.

**Where transactions are required in this project:**

Enrolling in a course — create the Enrollment row AND create the initial ReadingProgress record at the same time. If one fails, neither is saved.

Saving content with embeddings — save the CourseContent chunk AND the embedding vector in the same operation. If the embedding API call fails, do not save a row with an empty vector.

Saving a chat message — save the user's question AND the AI answer as a pair. Never save a question with no answer or an answer with no question.

Bulk notifications — when new content is added to a course with 500 enrolled users, create all 500 notification rows in a single transaction. If it fails halfway, no notifications are created — the job retries cleanly.

Publishing a course — mark the course as published AND trigger embedding generation for all its chunks in one operation. If embedding fails, the course stays in draft.

---

### Soft Deletes — Never Permanently Delete Important Data

Instead of deleting rows, add a `deletedAt` column to sensitive tables. When something is deleted, `deletedAt` is set to the current timestamp. All queries automatically filter out rows where `deletedAt` is not null.

TypeORM supports this natively with `@DeleteDateColumn()` — no manual filtering needed.

**Tables that use soft deletes:**

| Table | Reason |
|---|---|
| User | Accounts can be recovered, audit trail preserved |
| Course | Deleted courses can be restored with all content intact |
| Enrollment | Unenrollment history is preserved |
| CourseContent | Content can be restored if deleted by mistake |

Hard deletes (permanent) are used only for: chat messages (user explicitly requests deletion), notifications (mark as read is enough), reading progress records.

---

### Data Loss Prevention

**Backups:**
PostgreSQL should be backed up on a schedule:
- Full backup once per day
- Point-in-time recovery (PITR) enabled so any moment in time can be restored

Supabase (recommended hosting) handles both automatically on the free tier. No setup required. Verify backup is enabled before going live.

**Database-level constraints:**
Application code can have bugs. Database constraints are the final guard against bad data reaching the database.

Constraints to enforce on every relevant table:
- `NOT NULL` on every column that must always have a value
- `UNIQUE` on User.email — two accounts can never share an email
- `FOREIGN KEY` constraints on all FK columns with `ON DELETE CASCADE` or `ON DELETE RESTRICT` as appropriate
- `CHECK` constraints on all enum columns — a course level can only ever be one of the four valid values, enforced at the database level not just the application level

**Connection pooling:**
Under load, opening a new database connection for every request is expensive and can exhaust the connection limit. Use PgBouncer or TypeORM's built-in connection pool. Set `max` connections to a sensible number (default 10, adjust based on server size).

---

### Storage Management

| Content | Size per unit |
|---|---|
| 1000-word text chunk | 6–8 KB |
| Google embedding vector (768 dimensions) | 3 KB |
| One chunk with embedding | ~10 KB |
| Full 300-page textbook (150 chunks) | ~1.5 MB |
| 100 full textbooks | ~150 MB |
| 600 full textbooks | ~1 GB |

PostgreSQL handles single-digit gigabytes comfortably on a basic server. Embedding vectors are the heaviest part — plain text is cheap to store.

**Storage rules:**
- Keep chunk size at 1000 words — smaller chunks create more rows and more vectors, larger chunks hurt RAG precision
- Only generate embeddings when a course is published — do not embed draft content
- When a course is soft-deleted or unpublished, clear the `embedding` column to save space. The text body is kept. Vectors can be regenerated from text when the course is republished.
- Monitor table sizes monthly in production using PostgreSQL's built-in size functions

**When to consider upgrading:**
pgvector handles several million vectors on a standard server. Only consider moving to a dedicated vector database like Pinecone or Qdrant if you exceed 10 million chunks — which is tens of thousands of full textbooks. That is very far away.

**Recommended hosting:** Supabase — free tier includes PostgreSQL with pgvector already enabled, automated daily backups, and point-in-time recovery. No manual pgvector setup needed.

---

## Logging Strategy

All significant events are logged using Winston with structured JSON output so logs can be parsed and monitored easily.

What gets logged:
- Every incoming request (method, route, status code, response time)
- Every AI call (courseId, question length, cache hit or miss, response time)
- Every content ingestion job (sourceType, sourceUrl, chunks created)
- All errors with full stack traces
- Daily limit hits (userId, date)

Log levels: `error`, `warn`, `info`, `debug`. Production runs at `info`, development at `debug`.

---

## Testing Strategy

No serious backend ships without tests. This project has three levels of testing.

### Unit Tests

Test one service method in isolation. All dependencies — repositories, AI service, Redis, email service — are mocked. You are only testing the logic of that one function.

Every service in the project gets unit tests. Priority services to cover first:

| Service | What to test |
|---|---|
| AuthService | Register, login, refresh token, logout, password reset token generation |
| CoursesService | Create, publish, personalised feed ordering, level and category filtering |
| EnrollmentsService | Enroll, unenroll, duplicate enrollment rejection |
| ChatService | Cache hit returns immediately, cache miss calls AI, daily limit blocks at 5, free user blocked at limit |
| IngestionService | URL scraping returns clean text, PDF extraction returns text, invalid URL rejected |
| CourseContentService | Chunking splits text at correct word count, correct chunkIndex and totalChunks assigned |
| NotificationsService | Notification created on course publish, notification created on content added |

**Tool:** Jest (built into NestJS)

---

### Integration Tests

Test a full module working with a real test database. No mocks for the database layer — actual PostgreSQL queries run against a dedicated test database that resets between test runs.

Catches bugs that unit tests miss because mocks hide real database behaviour — constraint violations, query edge cases, transaction rollbacks.

**What to integration test:**
- Full enrollment flow including duplicate check at database level
- Pagination queries return correct total counts
- Soft delete filters deleted records from all queries
- pgvector similarity search returns correct chunks

**Tool:** Jest + a dedicated test PostgreSQL database (spun up via Docker in CI)

---

### E2E Tests

Test the full HTTP request/response cycle. NestJS spins up the entire application and real HTTP requests are sent to real endpoints. Assert on response status codes, response shapes, and side effects.

**Priority E2E tests:**

| Scenario | What is verified |
|---|---|
| Register then login | Returns access token and refresh token |
| Unauthenticated request | Returns 401 |
| Non-admin hits admin route | Returns 403 |
| Unenrolled user hits chat | Returns 403 |
| Free user hits 6th AI question | Returns 429 |
| Course published | Embeddings job queued, notifications created |
| Full chat flow | Question received, AI answer returned, message saved |

**Tool:** Jest + Supertest

---

### Coverage Target

Aim for 70% code coverage minimum. 100% is not realistic or necessary — focus on covering all critical paths, edge cases, and failure scenarios. Coverage reports are generated as part of the CI pipeline on every push.

---

## Error Handling

### Global Exception Filter

A single `GlobalExceptionFilter` class is applied in `main.ts`. It catches every unhandled exception in the entire application, logs it with full context (userId, route, timestamp, stack trace), and returns a clean formatted response to the client.

Stack traces, database error messages, and internal details never reach the client in production. The client always receives a consistent error shape.

---

### Custom Exception Classes

Instead of throwing generic errors, services throw meaningful domain exceptions that map to specific HTTP status codes and error codes.

| Exception | HTTP Status | Error Code |
|---|---|---|
| `CourseNotFoundException` | 404 | `COURSE_NOT_FOUND` |
| `AlreadyEnrolledException` | 409 | `ALREADY_ENROLLED` |
| `NotEnrolledException` | 403 | `NOT_ENROLLED` |
| `DailyLimitExceededException` | 429 | `DAILY_LIMIT_EXCEEDED` |
| `InvalidUrlException` | 400 | `INVALID_URL` |
| `EmbeddingGenerationFailedException` | 500 | `EMBEDDING_FAILED` |
| `ContentIngestionFailedException` | 500 | `INGESTION_FAILED` |
| `InvalidResetTokenException` | 400 | `INVALID_RESET_TOKEN` |
| `ExpiredResetTokenException` | 400 | `RESET_TOKEN_EXPIRED` |
| `UnauthorisedOwnershipException` | 403 | `ACCESS_DENIED` |

Frontend developers handle specific errors programmatically using the `code` field — not by parsing message strings.

---

## Standardised API Response Shape

Every endpoint returns the same JSON envelope. Applied globally via a `ResponseInterceptor` and `GlobalExceptionFilter` in `main.ts`.

**Success response:**
```json
{
  "success": true,
  "data": { },
  "message": "Course fetched successfully",
  "timestamp": "2026-03-06T12:00:00Z"
}
```

**Paginated list response:**
```json
{
  "success": true,
  "data": {
    "items": [ ],
    "total": 120,
    "page": 1,
    "limit": 20,
    "totalPages": 6
  },
  "message": "Courses fetched successfully",
  "timestamp": "2026-03-06T12:00:00Z"
}
```

**Error response:**
```json
{
  "success": false,
  "error": {
    "code": "COURSE_NOT_FOUND",
    "message": "The requested course does not exist"
  },
  "statusCode": 404,
  "timestamp": "2026-03-06T12:00:00Z",
  "path": "/api/v1/courses/99"
}
```

---

## Pagination

Every endpoint that returns a list is paginated. Without pagination a single request could return thousands of rows, crash the client, and hammer the database.

**Query params on every list endpoint:**
- `?page=1` — which page (default 1)
- `?limit=20` — how many items per page (default 20, max 100)

A shared `PaginationDto` class is used across all endpoints — written once, reused everywhere. TypeORM's `findAndCount()` returns both the data and total count in a single query.

**Endpoints and their default limits:**

| Endpoint | Default limit |
|---|---|
| GET /api/v1/courses | 20 |
| GET /api/v1/courses/:id/content | 20 |
| GET /api/v1/enrollments/my | 20 |
| GET /api/v1/chat/sessions | 20 |
| GET /api/v1/chat/sessions/:id (messages) | 50 |
| GET /api/v1/notifications | 20 |
| GET /api/v1/admin/analytics (user list) | 50 |

---

## Background Jobs — BullMQ

Some operations are too slow or too risky to run inside an HTTP request. A 300-page PDF takes 30–45 seconds to embed. Running that synchronously would time out and fail silently.

BullMQ offloads heavy work to background workers. The HTTP request returns immediately with `202 Accepted` and the real work happens asynchronously. BullMQ is backed by Redis which is already in the stack.

```bash
npm install @nestjs/bullmq bullmq
```

**Jobs in this project:**

| Job | Trigger | Worker responsibility |
|---|---|---|
| `embed-content` | Content saved or course published | Generate embeddings for all chunks, save vectors |
| `send-notifications` | Course published, content added, daily limit hit | Create notification rows for all relevant users |
| `send-email` | Password reset requested, user registered | Send transactional email via EmailService |
| `clear-embeddings` | Course unpublished or soft deleted | Clear embedding vectors to free space |

**Retry strategy:** All jobs retry automatically up to 3 times with exponential backoff on failure. Failed jobs after 3 retries are moved to a dead-letter queue and logged as errors. This means a temporary Gemini API outage does not permanently break content ingestion — jobs retry when the service recovers.

**Flow for PDF ingestion with job queue:**
1. Admin submits PDF URL
2. `CourseContentService` saves raw text chunks — fast, synchronous
3. `CourseContentService` dispatches `embed-content` job to BullMQ queue
4. HTTP response returns `202 Accepted` immediately
5. Background worker picks up the job, calls Google Embeddings, saves vectors
6. If it fails, BullMQ retries up to 3 times automatically

---

## Email Service

Transactional emails are handled by a dedicated `EmailModule` that wraps the email provider SDK. Nothing else in the app calls the email provider directly — everything goes through `EmailService`. This means switching providers requires changing one file.

**Recommended provider:** Resend — 3000 free emails per month, simple API, reliable delivery.

**Alternative:** Nodemailer + Gmail SMTP — completely free, suitable for development and small scale.

```bash
npm install resend
```

**Emails sent by this platform:**

| Email | Trigger | Content |
|---|---|---|
| Welcome | User registers | Welcome message, getting started guide |
| Password reset | Forgot password request | Reset link with token, 15-minute expiry warning |
| New course alert | New course matching user level/category published | Course title, description, direct enroll link |

Email templates are clean HTML files stored in a `templates/` directory. No heavyweight templating engine needed at this stage.

---

## Health Checks

`GET /api/v1/health` — public endpoint, no authentication required. Used by Docker, load balancers, and monitoring tools to verify the application is healthy.

```bash
npm install @nestjs/terminus
```

**What is checked on every health ping:**

| Check | What it verifies |
|---|---|
| Database | Can connect to PostgreSQL and run a query |
| Redis | Can connect to Redis and receive a ping response |
| Memory heap | Heap usage is below 90% of available memory |
| Disk | Disk usage is below 90% of available space |

**Healthy response:**
```json
{
  "status": "ok",
  "info": {
    "database": { "status": "up" },
    "redis": { "status": "up" },
    "memory": { "status": "up" },
    "disk": { "status": "up" }
  }
}
```

**Unhealthy response:**
```json
{
  "status": "error",
  "error": {
    "database": { "status": "down", "message": "Connection refused" }
  }
}
```

Docker's `HEALTHCHECK` instruction pings this endpoint every 30 seconds. If it fails three times in a row, Docker restarts the container automatically.

---

## Response Compression

Large list responses and content bodies are gzip-compressed before sending. Reduces bandwidth usage and speeds up response times for clients.

```bash
npm install compression
npm install --save-dev @types/compression
```

Applied once globally in `main.ts`. Responses above 1KB are automatically compressed. HTTP clients decompress automatically — no frontend code needed.

---

## Environment Configuration

`@nestjs/config` with `Joi` schema validation ensures all required environment variables are present and correctly typed at application startup. If anything is missing or wrong, the app refuses to start with a clear error message — instead of crashing mysteriously later when the variable is first used.

```bash
npm install @nestjs/config joi
```

All configuration is accessed through a typed `ConfigService` — not raw `process.env` calls scattered through the codebase. TypeScript catches misuse at compile time and autocomplete works on all config values.

**Full environment variables with types and defaults:**

```
# Application
PORT=3000                          # number, default 3000
NODE_ENV=production                # 'development' | 'production' | 'test'

# Database
DB_HOST=                           # string, required
DB_PORT=5432                       # number, default 5432
DB_USERNAME=                       # string, required
DB_PASSWORD=                       # string, required
DB_DATABASE=                       # string, required

# JWT
JWT_ACCESS_SECRET=                 # string, required, min 32 chars
JWT_ACCESS_EXPIRES_IN=15m          # string, default 15m
JWT_REFRESH_SECRET=                # string, required, min 32 chars
JWT_REFRESH_EXPIRES_IN=7d          # string, default 7d

# Redis
REDIS_HOST=                        # string, required
REDIS_PORT=6379                    # number, default 6379

# Google AI
GEMINI_API_KEY=                    # string, required
GEMINI_MODEL=gemini-1.5-flash      # string, default gemini-1.5-flash
GEMINI_EMBEDDING_MODEL=text-embedding-004  # string, required

# Email
RESEND_API_KEY=                    # string, required
EMAIL_FROM=noreply@yourplatform.com  # string, required

# App URL (used in email links)
APP_URL=https://yourplatform.com   # string, required
```

---



```
src/
├── auth/
│   ├── auth.controller.ts
│   ├── auth.service.ts
│   ├── auth.module.ts
│   ├── jwt.strategy.ts
│   └── dto/
├── users/
│   ├── users.controller.ts           ← profile update, plan upgrade, level change
│   ├── users.service.ts
│   ├── users.module.ts
│   └── entities/user.entity.ts
├── courses/
│   ├── courses.controller.ts
│   ├── courses.service.ts
│   ├── courses.module.ts
│   └── entities/course.entity.ts
├── course-content/
│   ├── course-content.controller.ts
│   ├── course-content.service.ts
│   ├── course-content.module.ts
│   ├── course-content.helpers.ts     ← chunking logic lives here
│   └── entities/course-content.entity.ts
├── ingestion/
│   ├── ingestion.service.ts          ← URL scraping and PDF extraction
│   └── ingestion.module.ts
├── embeddings/
│   ├── embeddings.service.ts         ← Google embedding model calls
│   └── embeddings.module.ts
├── enrollments/
│   ├── enrollments.controller.ts
│   ├── enrollments.service.ts
│   ├── enrollments.module.ts
│   └── entities/enrollment.entity.ts
├── reading-progress/
│   ├── reading-progress.service.ts
│   ├── reading-progress.module.ts
│   └── entities/reading-progress.entity.ts
├── chat/
│   ├── chat.controller.ts
│   ├── chat.service.ts
│   ├── chat.module.ts
│   └── entities/
│       ├── chat-session.entity.ts
│       └── chat-message.entity.ts
├── notifications/
│   ├── notifications.controller.ts
│   ├── notifications.service.ts
│   ├── notifications.module.ts
│   └── entities/notification.entity.ts
├── admin/
│   ├── admin.controller.ts           ← analytics endpoints
│   ├── admin.service.ts
│   └── admin.module.ts
├── ai/
│   ├── ai.service.ts                 ← Gemini API calls
│   └── ai.module.ts
├── email/
│   ├── email.service.ts              ← Resend SDK wrapper
│   ├── email.module.ts
│   └── templates/
│       ├── welcome.html
│       ├── password-reset.html
│       └── new-course-alert.html
├── jobs/
│   ├── jobs.module.ts                ← BullMQ queue definitions
│   ├── embed-content.processor.ts
│   ├── send-notifications.processor.ts
│   ├── send-email.processor.ts
│   └── clear-embeddings.processor.ts
├── health/
│   ├── health.controller.ts          ← GET /api/v1/health
│   └── health.module.ts
├── common/
│   ├── filters/
│   │   └── global-exception.filter.ts
│   ├── interceptors/
│   │   └── response.interceptor.ts
│   ├── guards/
│   │   ├── roles.guard.ts
│   │   ├── ownership.guard.ts
│   │   ├── enrollment.guard.ts
│   │   └── plan.guard.ts
│   ├── dto/
│   │   └── pagination.dto.ts         ← shared pagination params
│   └── exceptions/
│       ├── course-not-found.exception.ts
│       ├── already-enrolled.exception.ts
│       ├── daily-limit-exceeded.exception.ts
│       └── ...
├── config/
│   └── config.schema.ts              ← Joi validation schema for env vars
├── cache/
│   ├── cache.service.ts              ← Redis read/write and daily limit tracking
│   └── cache.module.ts
├── logger/
│   ├── logger.service.ts             ← Winston setup
│   └── logger.module.ts
└── app.module.ts
```

---

## Build Order

1. Set up the NestJS project and install all dependencies
2. Configure environment variables with @nestjs/config and Joi validation schema
3. Configure Helmet, CORS, compression, ClassSerializerInterceptor, ResponseInterceptor, GlobalExceptionFilter, EventEmitter, and CQRS globally in main.ts
4. Connect PostgreSQL, enable pgvector extension, and configure TypeORM with migrations (synchronize: false)
5. Set up Redis, build the Cache module, and configure BullMQ job queues
6. Set up Winston and build the Logger module
7. Build common module — pagination DTO, all custom exceptions, all guards
8. Build User entity and Auth module (register, login, access + refresh tokens, logout, forgot/reset password)
9. Build Email module (Resend integration, welcome and password reset templates)
10. Build Courses module (CRUD, publish/unpublish, level, category, personalised feed, emit course.published event)
11. Build Ingestion service (URL scraping with SSRF protection, PDF extraction)
12. Build Embeddings service (Google embedding model, listen for course.published and content.added events)
13. Build CourseContent module (chunking, all three source types, dispatch embed-content job, emit content.added event)
14. Write and run migrations for all indexes including HNSW index on embedding column
15. Build Enrollments module with progress tracking and transactions
16. Build ReadingProgress module (track pages read, update progress percentage)
17. Build AI service (Gemini API call, prompt builder)
18. Build Chat module with CQRS (AskQuestionCommand, GetChatSessionsQuery, GetChatMessagesQuery, RAG search, cache, daily limit)
19. Build Notifications module (listen for events, dispatch send-notifications job, inbox fetch, mark as read)
20. Build Jobs module (all four BullMQ processors with retry logic)
21. Build Admin analytics module
22. Build Health module (@nestjs/terminus with database, Redis, memory, disk checks)
23. Configure per-route rate limiting
24. Add full Swagger documentation (operations, responses, examples, error codes)
25. Write Dockerfile and docker-compose.yml with HEALTHCHECK instruction
26. Write GitHub Actions CI workflow (type check, unit tests, coverage report)
27. Write unit tests for all services
28. Write integration tests for critical flows
29. Write E2E tests for all major user journeys
30. Write a solid README

---

## Dependencies to Install

```bash
npm install @nestjs/jwt @nestjs/passport passport passport-jwt bcrypt
npm install @nestjs/throttler
npm install @nestjs/cqrs
npm install @nestjs/event-emitter
npm install @nestjs/bullmq bullmq
npm install @nestjs/terminus
npm install @nestjs/config joi
npm install axios cheerio
npm install pdf-parse
npm install ioredis
npm install @google/generative-ai
npm install winston nest-winston
npm install pgvector
npm install helmet
npm install compression
npm install class-transformer
npm install resend

npm install --save-dev @types/bcrypt @types/cheerio @types/pdf-parse @types/compression
```

---

## Docker Setup

The app ships with two Docker files.

**Dockerfile** — builds the NestJS app into a production image.

**docker-compose.yml** — spins up three services together:
- `app` — the NestJS API
- `db` — PostgreSQL with pgvector extension enabled
- `redis` — Redis for caching and rate limiting

With Docker, anyone can clone the repo and run the entire stack with one command: `docker-compose up`. This is what makes it truly production-ready.

---

## GitHub Actions CI Workflow

A workflow file at `.github/workflows/ci.yml` runs automatically on every push and pull request. It:
1. Installs dependencies
2. Runs the TypeScript compiler to check for type errors
3. Runs all unit tests with coverage report
4. Runs E2E tests against a test database spun up in Docker
5. Reports pass or fail on the pull request

This means broken code can never be merged accidentally. Every serious backend project has this.

---

## Environment Variables Needed

Managed via `@nestjs/config` with Joi schema validation. The app refuses to start if any required variable is missing. See the Environment Configuration section for full details with types and defaults.

```
# Application
PORT=3000
NODE_ENV=production

# Database
DB_HOST=
DB_PORT=5432
DB_USERNAME=
DB_PASSWORD=
DB_DATABASE=

# JWT
JWT_ACCESS_SECRET=
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_SECRET=
JWT_REFRESH_EXPIRES_IN=7d

# Redis
REDIS_HOST=
REDIS_PORT=6379

# Google AI
GEMINI_API_KEY=
GEMINI_MODEL=gemini-1.5-flash
GEMINI_EMBEDDING_MODEL=text-embedding-004

# Email
RESEND_API_KEY=
EMAIL_FROM=noreply@yourplatform.com

# App
APP_URL=https://yourplatform.com
```

---

## README Sections to Include

- Project description and platform concept
- Tech stack
- Features list
- Architectural design — the four patterns used and exactly where each one applies
- How RAG and semantic search works
- How the three content source types work
- How chunking works and why it matters
- How caching and daily limits work
- Free vs Pro plan differences
- Security architecture — auth flow, guards, rate limiting, SSRF protection
- Database strategy — migrations, indexes, transactions, soft deletes, backups
- How course levels and categories work and how the feed is personalised
- Background jobs — what runs async and why
- Testing strategy — how to run unit, integration, and E2E tests
- Docker setup and one-command startup
- Environment variables
- API documentation link (Swagger)
- Future features roadmap

---

## What Makes This Project Stand Out

- Four complementary architectural patterns — Layered Architecture, Modular Monolith, Event-Driven, and CQRS — each applied where it makes sense shows senior-level architectural thinking
- RAG with pgvector is what actual AI products use — not keyword matching
- Semantic embeddings stored in PostgreSQL shows you know how to extend your existing database before reaching for a new tool
- Three content ingestion methods show you can handle real-world data pipelines
- Background job queue with BullMQ shows you understand async processing and resilience
- Three levels of testing — unit, integration, and E2E — with 70% coverage target shows you build software that can be maintained
- Global error handling with custom exceptions and standardised response shapes shows you think about API consumers
- Pagination on every list endpoint shows you think about scale from the start
- Production-grade security — access + refresh tokens, SSRF protection, per-route rate limiting, Helmet, input sanitisation
- Migrations instead of synchronize shows you understand production database management
- Proper indexes including HNSW on the vector column shows you think about query performance from day one
- Transactions on all multi-step operations shows you understand data integrity
- Soft deletes on sensitive tables shows you think about recoverability
- Level and category tagging with personalised feed shows real product thinking
- Free vs Pro tier shows you think about the business model, not just the code
- Health checks with @nestjs/terminus means the app integrates with Docker and monitoring tools properly
- Response compression, typed config validation, and environment-aware CORS — the small details that separate a portfolio project from a production one
- Docker + GitHub Actions CI means it can be deployed and maintained like a real product
- Clean modular structure means another developer can read and contribute immediately

---

## Future Features

### Highlight to Explain
Student highlights any line while reading and sends it with the chunkId. The API skips RAG search (source already known), builds a focused prompt, and returns a simple explanation.

Endpoint: `POST /api/v1/chat/sessions/:id/highlight`

```json
{
  "highlightedText": "The mitochondria is the powerhouse of the cell",
  "chunkId": 12
}
```

### Auto Quiz Generation
After a student reads a page, the API automatically generates 3–5 quiz questions from that chunk using Gemini. Questions and answers are saved and the student can test themselves.

### Teacher/Contributor Role
Open up content creation to a verified contributor role — a middle ground between admin and user. Contributors can submit content for admin approval before it goes live.

### Multiple AI Provider Support
Abstract the AI service behind an interface so the platform can switch between Gemini, Claude, or OpenAI by changing one environment variable. The current default is Gemini 1.5 Flash on the free tier.

### Live Push Notifications
Upgrade the current inbox-style notification system to real-time WebSocket push using Socket.io or NestJS's built-in WebSocket gateway. When new content is added or a daily limit is hit, the user receives an instant alert without needing to poll the notifications endpoint.

### Full-Text Search on Courses
Add a search endpoint that lets users search for courses by title, description, or category keywords. Can be implemented with PostgreSQL's built-in full-text search before reaching for a dedicated search engine.
