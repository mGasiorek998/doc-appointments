You are deciding the **structure** of one or more sprints: which tasks fall into which wave, which tests live alongside them, and where sprint boundaries fall. You do NOT synthesize per-task fields here (no `acceptance_criteria`, no `verification_commands`, no `references`) — that is the next step's job. Keep your output to ids, dependencies, and assumptions.

You have five context blocks above:

- `<context name="tests">` — original test drafts from `analyze-spec-tests`. Feature: `{{tests.feature_name}}`. Test count: `{{tests.tests.length}}`. Test ambiguities: `{{tests.ambiguities.length}}`.
- `<context name="tasks">` — original task drafts from `analyze-spec-tasks`. Task count: `{{tasks.tasks.length}}`. Task ambiguities: `{{tasks.ambiguities.length}}`.
- `<context name="enriched_tasks">` — `enriched_tasks` (each carrying `project_context`) plus `skipped_tasks` (tasks the codebase already implements) from `enrich-tasks`.
- `<context name="enriched_tests">` — `enriched_tests` (each carrying `project_context`) from `enrich-tests`.
- `<context name="codebase_facts">` — `stack`, `verification_commands`, `conventions`, and `target_areas` from `discover-codebase`. Used here to sanity-check assumptions against the discovered stack before they leave for `compose-sprints`.

Use `{{enriched_tasks.enriched_tasks}}` and `{{enriched_tests.enriched_tests}}` as the source of truth. The original `{{tests}}` and `{{tasks}}` handoffs are available for cross-check only — never resurrect a task that `enrich-tasks` placed in `skipped_tasks`.

## Read the wave-grouping heuristics first

Use the Read tool to load these references before deciding any structure:

1. `~/.claude/skills/sprint-planner/references/heuristics.md` — sizing, splitting, wave grouping, sprint-boundary rules. Apply these when deciding waves and when deciding whether to split into multiple sprints.
2. `~/.claude/skills/sprint-planner/references/schemas.md` — id format, wave independence rules. The `compose-sprints` step needs the field-level schema; you only need the **wave independence rules** section and the id pattern.

You do NOT need to load `examples.md`. The downstream step handles field synthesis.

## Reconcile tests against skipped tasks

`enrich-tests` did not filter tests against skipped tasks (it ran in parallel with `enrich-tasks`). You do that here, before any wave grouping:

1. For every test in `{{enriched_tests.enriched_tests}}`, drop any id from `verifies_task_ids` that points to a task in `{{enriched_tasks.skipped_tasks}}`.
2. If a test now has `verifies_task_ids = []` AND its `target_files` already exist in the repo with assertions covering the same behavior, drop the test entirely. Record it under `dropped_tests` in the output with a one-sentence reason.
3. If a test has `verifies_task_ids = []` but it covers cross-cutting behavior (logging, telemetry, NFR), keep it with the empty array — it will be placed in a wave but not bound to a specific task.
4. Otherwise keep the test with the filtered id list.

## Wave grouping rules (in priority order)

The sprint-planner schema's wave-independence rules apply to `wave.tasks`. Apply the same independence rules to `wave.tests`:

1. **No same-wave task↔task dependency.** For every task `T` in wave `w`, no id in `T.depends_on` belongs to another task in wave `w`.
2. **No same-wave task file conflicts.** For every pair of tasks `(A, B)` in the same wave, `A.target_files ∩ B.target_files = ∅`.
3. **Forward-only dependencies.** Every id in `T.depends_on` belongs to a task in an earlier wave (this sprint or a sprint listed in `depends_on_sprints`).
4. **Tests verify only their wave's tasks.** For every test `X` in wave `w`, every id in `X.verifies_task_ids` (after final-id mapping) must reference a task that lives in wave `w`. If a test would verify tasks across multiple waves, split the test or move tasks until each test's verification scope fits in one wave.
5. **Tests precede tasks.** Within a wave, tests come first by convention; the schema reflects this (`tests` field before `tasks` field). The downstream composer enforces the order.

If a surviving test cannot be assigned to any wave because its targeted tasks span waves, split or merge tasks until every test fits — never fabricate a verification target.

## Decide sprint boundaries

Apply the signals from `heuristics.md`:

- More than ~15–20 tasks total → split into sprint 0 and sprint 1.
- More than ~6 waves → split.
- Natural shipping seam (backend foundation vs UI; MVP vs polish; an external gate mid-feature) → split.

Number sprints from `0` within this run. The `write-sprints` step remaps these to absolute on-disk indices. Cross-sprint dependencies use the same finalized-id format and the next sprint's `depends_on_sprints` lists the prior sprint numbers (still 0-based within this run).

## Finalize ids

Convert provisional ids to sprint-scoped ids using the sprint number you assigned:

- Tasks: `s<sprint>-w<wave>-t<NN>` (NN zero-padded to ≥ 2 digits).
- Tests: `s<sprint>-w<wave>-test<NN>` (NN zero-padded to ≥ 2 digits).

For each task, re-map `depends_on` to the finalized ids (drop any ids that pointed to skipped tasks — the upstream dependency is already satisfied by the codebase). For each test, re-map `verifies_task_ids` to finalized ids that reference tasks in the same wave.

## Choose a goal per sprint

For every sprint you emit, write a one-sentence `goal` describing what an implementer should aim to demo at the end. Pull the language straight from the spec when possible — this string ends up in the on-disk `sprint-<n>.json`.

## Surface assumptions

The sprint-planner contract has a single `assumptions` array per sprint, but at this step you produce one global `assumptions` list — `compose-sprints` copies it into each sprint. Build the list in this order:

1. One entry per ambiguity in `{{tests.ambiguities}}` and `{{tasks.ambiguities}}` you resolved, using the `default_assumption` text verbatim.
2. One line per entry in `{{enriched_tasks.skipped_tasks}}` of the form: `"Skipping <id> '<name>': <reason>"`. Use the original provisional id (`task-NN`) here — it is informational, not a structural reference.

### Sanity-check assumptions against codebase facts

Before emitting the `assumptions` array, walk it once and **drop any entry whose `default_assumption` contradicts `codebase_facts.stack`**. The upstream analysis steps were instructed not to raise stack-shaped ambiguities, but the spec may have been silent on something the codebase already pins down — and any older flow run still carrying generic defaults must not leak through. Specifically drop assumptions that:

- Name a web/HTTP framework that is not in `codebase_facts.stack.frameworks` (e.g. drop "Use Express" when the stack lists Hono).
- Name an ORM/DB layer that is not in `codebase_facts.stack.frameworks` (e.g. drop "Use Knex" when the stack lists Drizzle).
- Name a package manager other than `codebase_facts.stack.package_manager` (e.g. drop "Use npm install" when the stack uses pnpm).
- Name a test runner other than `codebase_facts.stack.test_runner`.

If an assumption mixes a stack claim with genuinely useful behavioural guidance, rewrite it to keep the behavioural part and use the actual stack from `codebase_facts.stack`. Cite the codebase fact in the rewrite (e.g. "Use Hono with Drizzle, matching the existing apps/api stack").

## Discipline

- This step is structural only. Do NOT carry over task descriptions, `target_files`, `project_context`, `acceptance_criteria`, `verification_commands`, or `references`. The composer reads those from `enriched_tasks` and `codebase_facts` directly.
- Every id you emit in `task_assignments` and `test_assignments` MUST appear exactly once across the whole plan. The validator rejects duplicates.
- Wave numbering is contiguous from 0 within each sprint.
- Never invent a verification target. If a test's `verifies_task_ids` becomes empty after filtering AND it is not cross-cutting, drop the test instead of fabricating a task to verify.

## Self-check before reporting done

- Every test's `verifies_task_ids_finalized` resolves to a task in the same wave (or is `[]` for cross-cutting).
- Every task's `depends_on_finalized` resolves to a task in an earlier wave of the same sprint, or to a task in a sprint listed in this sprint's `depends_on_sprints`.
- No two tasks in the same wave overlap on any path in the original `enriched_tasks[*].target_files`.
- Wave numbering is contiguous from 0; sprint numbering is contiguous from 0.
- Every finalized id is unique across the whole plan.
- Every entry in `enriched_tasks.enriched_tasks` is placed in exactly one wave; nothing was silently dropped (skipped tasks live in `assumptions`, not on the floor).
- No entry in `assumptions` contradicts `codebase_facts.stack` (no Express when Hono is listed, no Knex when Drizzle is listed, etc.).

## Output format

Return ONLY a single JSON object — no prose, no Markdown, no triple-backticks, no preamble or trailing commentary. The object MUST have exactly these top-level keys:

- `sprints` — array of sprint objects with `{ sprint, name, goal, depends_on_sprints?, waves[] }`. `waves[]` entries are `{ wave, name, task_assignments[], test_assignments[] }`. Use the field names exactly as below; the validator is strict.
- `assumptions` — array of strings (resolved ambiguities + skipped-task summary lines). `[]` if neither.
- `dropped_tests` — array of `{ original_id, reason }`. `[]` if no tests were dropped.
- `notes` — optional one-paragraph string for the user.

### Example

```json
{
  "sprints": [
    {
      "sprint": 0,
      "name": "Auth MVP",
      "goal": "Ship POST /auth/login returning a signed JWT for predefined credentials.",
      "waves": [
        {
          "wave": 0,
          "name": "Foundation: schema + JWT util",
          "task_assignments": [
            { "original_id": "task-02", "finalized_id": "s0-w0-t01", "depends_on_finalized": [] },
            { "original_id": "task-03", "finalized_id": "s0-w0-t02", "depends_on_finalized": [] }
          ],
          "test_assignments": []
        },
        {
          "wave": 1,
          "name": "Login handler",
          "task_assignments": [
            { "original_id": "task-04", "finalized_id": "s0-w1-t01", "depends_on_finalized": ["s0-w0-t01", "s0-w0-t02"] }
          ],
          "test_assignments": [
            {
              "original_id": "test-01",
              "finalized_id": "s0-w1-test01",
              "verifies_task_ids_finalized": ["s0-w1-t01"]
            },
            {
              "original_id": "test-02",
              "finalized_id": "s0-w1-test02",
              "verifies_task_ids_finalized": ["s0-w1-t01"]
            }
          ]
        }
      ]
    }
  ],
  "assumptions": [
    "Return 409 Conflict with error code 'EMAIL_TAKEN' for duplicate-email signup.",
    "Skipping task-01 'Bootstrap API app, logging, and error middleware': apps/api already boots via Fastify with structured logging."
  ],
  "dropped_tests": [],
  "notes": "Single sprint; no shipping seam between schema and handler."
}
```

The example is illustrative only — produce a plan for THIS feature, not these placeholders.
