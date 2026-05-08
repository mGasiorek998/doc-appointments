# plan-sprint

`●─▶●─▶●─▶●  plan-sprint`

Codebase-first sprint planner. Walks the repo to capture stack and conventions before any spec analysis runs, then composes sprints whose waves colocate tests with the implementation tasks they verify. Output lands under the run's artifacts directory so each invocation is self-contained.

## What it does

```
                                            ┌─▶ analyze-spec-tests ─┐                  ┌─▶ enrich-tasks ─┐
                                            │                       │                  │                 │
   {input.specPath} ──▶ discover-codebase ──┤                       ├──▶ spec-barrier ─┤                 ├──▶ plan-waves ──▶ compose-sprints ──▶ write-sprints
                                            │                       │                  │                 │
                                            └─▶ analyze-spec-tasks ─┘                  └─▶ enrich-tests ─┘
```

1. **discover-codebase** (entry point) — reads the spec at `{input.specPath}`, then walks the repo (CLAUDE.md, manifests, domain-relevant directories) and emits a small fact sheet: `stack`, `verification_commands`, `conventions`, `target_areas`. Runs first so every downstream step is grounded in the actual frameworks and file layout.
2. **analyze-spec-tests** (parallel) — extracts test cases from the spec, using `codebase_facts.target_areas` for real test paths and `codebase_facts.stack.test_runner` for runner-specific idioms. Each test names its expected `input`, expected `output`, `type` (`unit` or `integration`), and the provisional task ids it verifies.
3. **analyze-spec-tasks** (parallel) — decomposes the spec into vertical-slice implementation tasks. Uses real paths from `codebase_facts.target_areas` for `target_files` and treats stack-shaped questions as already answered (no Express-vs-Hono ambiguities). Stack-shaped defaults never reach the assumptions array.
4. **enrich-tasks** (parallel) — for every task: classifies as done / partial / pending against the codebase, drops fully-done ones into `skipped_tasks`, and fills `project_context` on the survivors.
5. **enrich-tests** (parallel) — fills `project_context` on every test (test runner, fixtures, exemplar paths). Does not filter — `plan-waves` reconciles tests against `skipped_tasks`.
6. **plan-waves** — structural decisions only. Reconciles `verifies_task_ids` against `skipped_tasks`, groups remaining tests/tasks into waves under the independence rules, decides sprint boundaries, finalizes ids (`s<sprint>-w<wave>-tNN` / `…-testNN`), and surfaces assumptions. Sanity-checks the assumptions array against `codebase_facts.stack` and drops any entry that contradicts the discovered frameworks. Outputs an id-only `wave_plan` handoff.
7. **compose-sprints** — per-task field synthesis. Walks the wave plan and promotes each task into the full sprint-planner Task shape: synthesizes `acceptance_criteria` from colocated tests, picks `verification_commands` from the discovered scripts, and pulls `references` from `target_areas`. Carries enriched fields verbatim. Outputs a `composed_sprints` handoff with complete sprint objects numbered from `0`.
8. **write-sprints** — mechanical file I/O. Discovers this run's `.relay/runs/<runId>/artifacts/sprints/` directory, writes each composed sprint verbatim as `sprint-<n>.json`, and emits the run's manifest under the `plan` handoff name. No renumbering — each run owns a fresh artifacts directory.

History of the major changes:

- **0.3.0** split `explore-codebase` into `discover-codebase` + `enrich-tasks ∥ enrich-tests`. The original step was simultaneously walking the repo, doing per-task done-detection, filling `project_context` on every test and task, and re-emitting both arrays.
- **0.4.0** split `plan-and-write` into `plan-waves` + `compose-sprints` + `write-sprints`. The original step was simultaneously reading sprint-planner reference docs, reconciling tests, applying wave-grouping rules, finalizing ids, synthesizing three new fields per task, and writing every sprint file. The new pipeline isolates structural reasoning (Sonnet), per-task field synthesis (Opus), and disk writes (Sonnet) so any future timeout points at exactly one phase.
- **0.5.0** moved `discover-codebase` to the front of the flow and dropped the no-op `prep` step. `analyze-spec-tests` and `analyze-spec-tasks` now consume `codebase_facts` from the start, so their drafts (target_files, ambiguities) reference the real stack instead of generic placeholders. Output also moved from `.claude/sprints/` to `.relay/runs/<runId>/artifacts/sprints/`, which let `write-sprints` drop its renumbering machinery (the leading source of timeouts on dense specs).

## Test case schema

Each test object in `wave.tests[]` carries:

| Field | Type | Notes |
|---|---|---|
| `id` | `string` | `s<sprint>-w<wave>-test<NN>` |
| `name` | `string` | Imperative, e.g. "rejects passwords shorter than 8 chars". |
| `description` | `string` | What the test asserts and why. |
| `target_files` | `{ path, action }[]` | Test files the case adds to or creates. |
| `depends_on` | `string[]` | Other test ids reused for fixtures. Usually empty. |
| `input` | `string` | Concrete input the test exercises. |
| `output` | `string` | Expected output, error, status code, or side-effect. |
| `type` | `'unit' \| 'integration'` | unit = isolated; integration = real I/O or cross-module. |
| `project_context` | `string` | Test runner, helpers, exemplar paths. Filled in by `enrich-tests`. |
| `verifies_task_ids` | `string[]` | Task ids this test validates; must all live in the same wave. |

## Wave layout

```jsonc
{
  "wave": 0,
  "name": "Foundation: schema + validator",
  "tests": [ /* tests verifying only this wave's tasks; written first by convention */ ],
  "tasks": [ /* sprint-planner-schema task objects */ ]
}
```

The validator inherits from `sprint-planner` and enforces independence on `wave.tasks`. The `wave.tests` array is additive; the planner enforces that every test's `verifies_task_ids` resolves to a task in the same wave (rule 4 in `prompts/06_plan-waves.md`).

## Prerequisites

The validator step depends on the `sprint-planner` skill being installed at `~/.claude/skills/sprint-planner/`. Confirm with:

```bash
ls ~/.claude/skills/sprint-planner/scripts/validate_sprint.mjs
```

Install dependencies once before the first run:

```bash
cd .relay/flows/plan-sprint
npm install
npm run build
```

## Run

```bash
relay run plan-sprint --specPath ./docs/my-feature.md
```

The flow writes to `<cwd>/.relay/runs/<runId>/artifacts/sprints/sprint-<n>.json`. Each run owns a fresh artifacts directory; sprint numbering always starts at `0` for the run, and cross-sprint dependencies within a run are supported via `depends_on_sprints`. Downstream tools (e.g. migration-forge) should be pointed at the run's artifacts directory.

## Configuration

| Field | Type | Default | Notes |
|---|---|---|---|
| `specPath` | `string` | (required) | Path to the feature specification markdown file. Relative paths resolve against cwd. |

Models per step (override via `relay run plan-sprint --model.<step>=<model>`):

| Step | Default model |
|---|---|
| `discover-codebase` | `sonnet` (entry point: spec read + repo walk) |
| `analyze-spec-tests` | `sonnet` |
| `analyze-spec-tasks` | `sonnet` |
| `enrich-tasks` | `sonnet` (heavier reasoning: done-detection on each task) |
| `enrich-tests` | `sonnet` |
| `plan-waves` | `sonnet` (structural only: reconcile, wave-group, finalize ids) |
| `compose-sprints` | `opus` (per-task field synthesis: `acceptance_criteria`, `verification_commands`, `references`) |
| `write-sprints` | `sonnet` (mechanical I/O: discover run dir, write composed sprints) |

## Outputs

- `.relay/runs/<runId>/artifacts/sprints/sprint-<n>.json` — one or more sprint files under the run's artifacts directory. Each wave contains `tests[]` and `tasks[]`. Each run starts numbering at `0`.
- Intermediate handoff `codebase_facts` — `stack`, `verification_commands`, `conventions`, `target_areas` from `discover-codebase`. Consumed by every downstream step.
- Intermediate handoff `wave_plan` — id-only structural plan from `plan-waves` (kept on the run for inspection; not consumed outside this flow).
- Intermediate handoff `composed_sprints` — full sprint objects from `compose-sprints`, already numbered from `0`.
- Final handoff `plan` — JSON manifest listing files written (with full paths), total test/task/wave counts, max wave width, assumptions made, and any planner notes.

## Estimated cost and duration

- **Cost:** $0.30–$2.00 per run. The two parallel `analyze-spec-*` branches plus the parallel `enrich-*` branches roughly double prompt count vs the original linear flow but cut wall-clock time on long specs; the `compose-sprints` step on opus still dominates. The 0.4.0 split adds two cheap Sonnet steps either side of it.
- **Duration:** 5–16 minutes depending on spec size and codebase footprint. The 0.4.0 split keeps each prompt well under the 600s ceiling — `plan-waves` (Sonnet, ids only) and `write-sprints` (Sonnet, mechanical I/O) are short, leaving the full timeout budget to `compose-sprints`.

## Customization

- **Cheaper synthesis.** Remove `model: 'opus'` from `compose-sprints` in `flow.ts` to fall back to sonnet. Acceptance-criteria quality may regress.
- **Skip the test branch.** If you do not want test cases, drop `analyze-spec-tests` and `enrich-tests` (and the matching barriers' references); remove `tests` and `enriched_tests` from the `contextFrom` arrays. The flow degrades to a discover→enrich-tasks→plan-waves→compose-sprints→write-sprints→validate shape.
- **Stricter handoffs.** Schemas under `schemas/` are passed via `output.schema` on each prompt step; the relay-core validator rejects malformed handoffs before downstream steps run. Tighten field types or add invariants there to fail fast.
- **Different output directory.** Change the run-dir discovery and `Write` paths in `prompts/08_write-sprints.md`. Default is `<runDir>/artifacts/sprints/`; if you point downstream tooling elsewhere, update the prompt to match.
- **Publish to a stable project location.** If you want sprints copied into `.claude/sprints/` after a successful run (e.g. for human review or version control), add a follow-up script step that copies `<runDir>/artifacts/sprints/*.json` once `write-sprints` succeeds.

## License

MIT.
