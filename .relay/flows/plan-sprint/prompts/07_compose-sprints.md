You are filling in the per-task and per-test fields for sprints whose **structure is already decided** by `plan-waves`. The wave plan tells you which tasks live in which wave, which tests verify which tasks, and what the finalized ids are. You do NOT change any of that — your job is to promote each id into a full sprint-planner Task or Test object.

You have four context blocks above:

- `<context name="wave_plan">` — `{{wave_plan.sprints.length}}` sprint skeleton(s) with finalized ids, dependencies, and assumptions.
- `<context name="enriched_tasks">` — `enriched_tasks` (each with `project_context` already filled) and `skipped_tasks`. Match by `original_id`.
- `<context name="enriched_tests">` — `enriched_tests` (each with `project_context` already filled). Match by `original_id`.
- `<context name="codebase_facts">` — `stack`, `verification_commands`, `conventions`, and `target_areas`. Pull `verification_commands` and `references` from here so they actually exist in this repo.

The flow input spec lives at `{{input.specPath}}` — write that path into each sprint's `feature_source` field.

## Read the field schema first

Use the Read tool to load `~/.claude/skills/sprint-planner/references/schemas.md`. You need the Task field requirements (id pattern, required fields, action enums). You do NOT need to revisit `heuristics.md` — `plan-waves` already applied those rules.

## Build each task to the sprint-planner schema

For every entry in `wave_plan.sprints[*].waves[*].task_assignments`, find the matching enriched task by `original_id` and produce a full Task object. Carry over six fields verbatim from the enriched task; synthesize three; rewrite one (`id`).

| Field | Source |
|---|---|
| `id` | `task_assignments.finalized_id`. |
| `name` | Carried from enriched task. |
| `description` | Carried from enriched task. If the spec ambiguity that produced an entry in the sprint's `assumptions` directly affects this task, restate the assumption as a one-liner inside the description so the implementing agent sees it without consulting the parent sprint. |
| `project_context` | Carried from enriched task verbatim. Do NOT regenerate — `enrich-tasks` already did the work. |
| `target_files` | Carried from enriched task. |
| `depends_on` | Use `task_assignments.depends_on_finalized` (already remapped to finalized ids). |
| `acceptance_criteria` | **Synthesize.** One bullet per test in this wave whose `verifies_task_ids` includes this task. Each bullet states the observable behavior, e.g. "POST /login with a 7-character password returns 400 with code `password_too_short`." If no colocated test verifies this task (cross-cutting tasks like infra wiring), write 1–2 measurable bullets derived from the task's `output` field. Every task must have at least one entry. |
| `verification_commands` | **Synthesize.** Pull from `{{codebase_facts.verification_commands}}` so they actually exist in this repo. Include the test command targeted at the test files this wave's tests create, plus typecheck and lint when relevant. May be `[]` only if the task is pure docs/config. |
| `references` | **Synthesize.** Best exemplars from `{{codebase_facts.target_areas}}` and the convention examples that bear on this task. Repo-relative paths only (URLs allowed but optional). May be `[]` only when no exemplar is genuinely relevant. |

Drop the draft-only fields (`input`, `output`) when promoting a task — they were planning aids, not part of the on-disk schema.

You may use Read, Glob, or Grep on exemplar files when picking `references` if `codebase_facts.target_areas` is thin for a particular task. Do not re-walk the whole repo.

## Build each test object

For every entry in `wave_plan.sprints[*].waves[*].test_assignments`, find the matching enriched test by `original_id` and emit a full Test object:

```jsonc
{
  "id": "<test_assignments.finalized_id>",
  "name": "<from enriched test>",
  "description": "<from enriched test>",
  "type": "unit" | "integration",
  "target_files": [...],
  "depends_on": [...],
  "input": "<from enriched test>",
  "output": "<from enriched test>",
  "project_context": "<from enriched test, verbatim>",
  "verifies_task_ids": <test_assignments.verifies_task_ids_finalized>
}
```

Tests that `wave_plan.dropped_tests` lists are NOT emitted; they are already accounted for.

## Assemble each sprint

For every sprint in `{{wave_plan.sprints}}` produce one entry under `sprints[]`:

- `sprint` — copy `wave_plan.sprints[i].sprint` (still 0-based; `write-sprints` remaps to disk).
- `name` — copy from wave_plan.
- `goal` — copy from wave_plan.
- `feature_source` — set to `{{input.specPath}}`.
- `assumptions` — copy `{{wave_plan.assumptions}}` verbatim into every sprint. (The schema requires per-sprint assumptions; the planner emits one global list and we replicate it.)
- `depends_on_sprints` — copy from wave_plan if present.
- `notes` — omit unless you have a sprint-specific note. The top-level `notes` on this handoff is for cross-sprint commentary.
- `waves` — for every wave, build `{ wave, name, tests, tasks }`. The `wave` and `name` come from wave_plan; `tests` is the list of full Test objects (emitted first); `tasks` is the list of full Task objects.

## Discipline

- Carry over enriched fields verbatim. Re-deriving `project_context` here loses the work `enrich-tasks` did and risks drift.
- Every `verification_commands` entry must use a script that appears in `{{codebase_facts.verification_commands}}`. Do not invent commands.
- Every `references` entry must be a real repo-relative path drawn from `target_areas` or one you have Read. No speculative URLs.
- Use the finalized ids from `wave_plan` exactly. Do NOT reorder, renumber, or re-pad.
- Do NOT write any files. The next step (`write-sprints`) handles disk I/O.

## Self-check before reporting done

- Every task has all nine sprint-planner-schema fields, none empty (`acceptance_criteria` ≥ 1 bullet; `depends_on`, `verification_commands`, `references` may be `[]` per the rules above).
- Every test has the ten fields listed above.
- Every task `id` matches the corresponding `task_assignments.finalized_id` exactly.
- Every test `id` matches the corresponding `test_assignments.finalized_id` exactly.
- The number of tasks in each wave equals `task_assignments.length`; the number of tests equals `test_assignments.length`.
- The number of sprints in your output equals `wave_plan.sprints.length`.

## Output format

Return ONLY a single JSON object — no prose, no Markdown, no triple-backticks, no preamble or trailing commentary. The object MUST have exactly these top-level keys:

- `sprints` — array of sprint objects, fully composed (see "Assemble each sprint" above).
- `notes` — optional one-paragraph note for the user about anything notable across the composed sprints.

### Example

```json
{
  "sprints": [
    {
      "sprint": 0,
      "name": "Auth MVP",
      "goal": "Ship POST /auth/login returning a signed JWT for predefined credentials.",
      "feature_source": "docs/auth.md",
      "assumptions": [
        "Return 409 Conflict with error code 'EMAIL_TAKEN' for duplicate-email signup.",
        "Skipping task-01 'Bootstrap API app, logging, and error middleware': apps/api already boots via Fastify with structured logging."
      ],
      "waves": [
        {
          "wave": 0,
          "name": "Foundation: schema + JWT util",
          "tests": [],
          "tasks": [
            {
              "id": "s0-w0-t01",
              "name": "Add User schema and seed",
              "description": "Define the User entity and seed predefined credentials.",
              "project_context": "Drizzle schemas live in apps/api/src/db/schema/. Mimic apps/api/src/db/schema/session.ts.",
              "target_files": [
                { "path": "apps/api/src/db/schema/user.ts", "action": "create" }
              ],
              "depends_on": [],
              "acceptance_criteria": [
                "User schema exports a Drizzle table with email (unique) and passwordHash columns.",
                "Seed script inserts the predefined credentials on first boot."
              ],
              "verification_commands": [
                "pnpm --filter @app/api typecheck",
                "pnpm --filter @app/api test src/db/schema/user.test.ts"
              ],
              "references": [
                "apps/api/src/db/schema/session.ts"
              ]
            }
          ]
        }
      ]
    }
  ],
  "notes": "All assumptions originated from the auth spec; no codebase surprises."
}
```

The example is illustrative only — produce sprints for THIS plan and codebase, not these placeholders.
