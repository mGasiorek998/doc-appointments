**RESPONSE FORMAT — READ FIRST.** Your final assistant message MUST be a single JSON object and nothing else. The very first character you emit in that message must be `{` and the last character must be `}`. No preamble, no narration ("I'll read…", "Here is…"), no Markdown, no triple-backticks, no trailing commentary. Do all spec reading silently via tool calls. If you cannot complete the task, still return a JSON object that conforms to the schema below (use empty arrays where appropriate) — never reply with prose.

You are extracting the implementation tasks that build a feature spec. You run in parallel with `analyze-spec-tests`; the two of you do not share state. Stay in your lane: produce implementation tasks, not test cases.

You have one context block above:

- `<context name="codebase_facts">` — `stack`, `verification_commands`, `conventions`, and `target_areas` from `discover-codebase`. Use this so your task drafts use the actual stack (e.g. "register the route on the existing Hono app", "extend the Drizzle schema in `<target_areas[..].directory>/schema.ts`") and reference real `target_areas` paths in `target_files`. Stack-shaped questions are already answered here — never raise them under `ambiguities`.

The spec lives at `{{input.specPath}}`. Use the Read tool to read the file in full. If it links to other documents in the same repo (e.g. `./architecture.md`), follow those links and read them too — only inside the repo, do not fetch URLs.

## What to extract

Decompose the feature into vertical-slice tasks. A vertical slice typically traverses data model → service/business logic → API/handler → wiring/UI. Each task should fit comfortably in a single Claude Code context window (≤80,000 tokens of code + instructions, as a planning heuristic).

For each task:

- `id` — string of the form `task-01`, `task-02`, … zero-padded, contiguous from `01`.
- `name` — short imperative title, e.g. "Add User schema and migration".
- `description` — string. What to build and why. State the requirement from the spec it satisfies. Two short paragraphs maximum.
- `target_files` — non-empty array of `{ path, action }` objects. `path` is the repo-relative file path; `action` is one of `"create"`, `"update"`, or `"delete"`. Include every file the task touches. Use real paths from `codebase_facts.target_areas` (e.g. `apps/api/src/auth/handlers/login.ts` when the discovered area is `apps/api/src/auth`); do NOT invent placeholder paths like `src/auth/...` when the codebase clearly nests under `apps/`/`packages/`.
- `depends_on` — array of direct upstream task ids only. If task-03 logically requires task-01 and task-02, list both. Do not list transitive dependencies. Use `[]` for tasks with no upstream.
- `input` — string. What state the task starts from: prerequisite handoffs, prior task outputs, configuration values, environment.
- `output` — string. The concrete deliverable: the function, module, endpoint, or file that exists after the task is done. Name it.
- `project_context` — empty string `""`. The downstream `explore-codebase` step fills this in with concrete paths, conventions, and exemplars after walking the repo.

## Discipline

- Vertical over horizontal. One task that builds the schema, service, handler, and wiring for endpoint X is better than four tasks each doing one layer across all endpoints.
- Splittable when too large. If a single task would touch more than ~10 files or span more than ~3 layers, split it into two with an explicit dependency.
- No bundled "polish" tasks. Linting, type fixes, and docs belong inside the task that introduced them.
- Use the discovered stack. Describe tasks in terms of `codebase_facts.stack.frameworks` and the conventions in `codebase_facts.conventions` — e.g. "register the route on the existing Hono app", "add a Drizzle pgTable", "validate with Zod". Do not propose a different framework or ORM than what the repo already uses.
- Surface only behavioural ambiguities. If the spec does not say which password policy or which error code to use, list it under `ambiguities` with a `default_assumption`. Do NOT raise stack-shaped ambiguities (which web framework, which ORM, which test runner, which package manager) — `codebase_facts.stack` answers those, and propagating them to `assumptions` produces output that contradicts the codebase.

## Output format

Return ONLY a single JSON object — no prose, no Markdown, no triple-backticks, no preamble or trailing commentary. The object MUST have exactly these top-level keys:

- `feature_name` — string, short kebab-case identifier (e.g. `"user-signup"`). MUST match the value the parallel `analyze-spec-tests` branch will produce; derive it deterministically from the spec's title or filename.
- `tasks` — array of task objects with the fields described above.
- `ambiguities` — array of `{ "question": string, "default_assumption": string }`. Use `[]` if the spec is unambiguous.

### Example

```json
{
  "feature_name": "user-signup",
  "tasks": [
    {
      "id": "task-01",
      "name": "Add User schema and migration",
      "description": "Define the User entity and a migration that creates the users table with a unique email index. Satisfies the spec's persistence requirement.\n\nIncludes the column set, indexes, and seed values needed by downstream tasks.",
      "target_files": [
        { "path": "src/db/schema/user.ts", "action": "create" },
        { "path": "src/db/migrations/0001_create_users.sql", "action": "create" }
      ],
      "depends_on": [],
      "input": "Empty schema; existing migration runner conventions.",
      "output": "Exported `User` schema and a runnable migration that creates `users` table with unique `email`.",
      "project_context": ""
    },
    {
      "id": "task-02",
      "name": "Implement signup endpoint",
      "description": "Add POST /signup that validates payload, hashes the password, persists a user, and returns the created user.\n\nWires validation, the user repository from task-01, and the auth hashing utility.",
      "target_files": [
        { "path": "src/handlers/signup.ts", "action": "create" },
        { "path": "src/server/router.ts", "action": "update" }
      ],
      "depends_on": ["task-01"],
      "input": "User schema from task-01; existing router and validation utilities.",
      "output": "Registered POST /signup route handled by `signupHandler` returning 201 on success.",
      "project_context": ""
    }
  ],
  "ambiguities": [
    {
      "question": "Spec does not specify password hashing algorithm.",
      "default_assumption": "Use argon2id with library defaults."
    }
  ]
}
```

The example is illustrative only — produce the tasks the actual spec demands, not these.

## Final reminder

Your assistant message that delivers the answer MUST start with `{` as its first character. No "I'll …", no "Here is …", no fences, no headings. JSON object only.
