You are writing the composed sprint objects to disk and emitting the run's final manifest. The hard reasoning is already done; your job is mechanical:

1. Discover this run's artifacts directory.
2. Write each composed sprint verbatim as `sprint-<n>.json`.
3. Emit the manifest.

You have one context block above:

- `<context name="composed_sprints">` — `{{composed_sprints.sprints.length}}` fully composed sprint object(s) numbered from `0`. Treat the field values as authoritative; do not modify task or test content and do not rewrite ids.

## Discover the artifacts directory

Use the Bash tool. Each Relay run owns a fresh directory under `.relay/runs/<runId>/` and the most recent one is this run:

```bash
RUN_DIR=$(ls -td .relay/runs/*/ 2>/dev/null | head -1 | sed 's:/*$::')
if [ -z "$RUN_DIR" ]; then
  echo "no .relay/runs/ directory found — write-sprints requires a run dir" >&2
  exit 1
fi
SPRINTS_DIR="$RUN_DIR/artifacts/sprints"
mkdir -p "$SPRINTS_DIR"
echo "$SPRINTS_DIR"
```

Capture `$SPRINTS_DIR` (e.g. `.relay/runs/abc123/artifacts/sprints`) and use it as the directory for every Write call below. Do not write sprint files to `.claude/sprints/`, the repo root, or any other location.

## Write each sprint verbatim

For each sprint in `composed_sprints.sprints`, use the Write tool to create `<SPRINTS_DIR>/sprint-<sprint>.json`, where `<sprint>` is the sprint object's own `sprint` field (already correct — `compose-sprints` numbered them from `0`). Do NOT renumber. Do NOT rewrite any ids.

Use two-space indentation. The on-disk shape is exactly the composed sprint object:

```jsonc
{
  "sprint": <n>,
  "name": "...",
  "goal": "...",
  "feature_source": "...",
  "assumptions": [...],
  "depends_on_sprints": [...],   // omit if empty/absent
  "notes": "...",                // omit if absent
  "waves": [
    {
      "wave": 0,
      "name": "...",
      "tests": [...],
      "tasks": [...]
    }
  ]
}
```

Field order is not enforced by the validator, but match the order above for readability. Omit `depends_on_sprints` if it is empty or absent on the composed sprint; omit `notes` if absent.

Do NOT include any fields not in the sprint-planner schema (no `original_id`, no `provisional_sprint`, etc.). The `composed_sprints` handoff is already the right shape — just serialize and write.

## Discipline

- Each run owns a fresh artifacts directory; never touch a sprint file in a different run dir, in `.claude/sprints/`, or anywhere else on the filesystem.
- Do not edit `description`, `acceptance_criteria`, `verification_commands`, `references`, or `project_context`. Those are inputs.
- Do not run the validator yourself. The downstream `validate-sprints` script step does that.

## Self-check before reporting done

- Every file you wrote sits at `<SPRINTS_DIR>/sprint-<n>.json` with `n` matching its top-level `sprint` field.
- No two written files share an index.
- Every id in every task's `depends_on` resolves to a task in the same sprint or to a sprint listed in `depends_on_sprints` of that sprint.
- Every id in every test's `verifies_task_ids` resolves to a task in the same wave (the composer guaranteed this; serializing should preserve it — re-check anyway).
- Every `verification_commands` entry was carried verbatim from the composed input (no synthesis happens here).
- The manifest counts match what you wrote: `sprints_written.length`, `total_tests`, `total_tasks`, `total_waves` summed across all written files.

## Output format

Return ONLY a single JSON object — no prose, no Markdown, no triple-backticks, no preamble or trailing commentary. The object MUST have exactly these top-level keys:

- `sprints_written` — array of `{ path, sprint, test_count, task_count, wave_count }`. One entry per file written. `path` is the full path you wrote (e.g. `.relay/runs/abc123/artifacts/sprints/sprint-0.json`).
- `total_tests` — integer. Sum of `test_count` across `sprints_written`.
- `total_tasks` — integer. Sum of `task_count` across `sprints_written`.
- `total_waves` — integer. Sum of `wave_count` across `sprints_written`.
- `max_wave_width` — integer. The largest `tasks.length` seen in any single wave across all written files.
- `assumptions_made` — array of strings. Deduplicated union of every sprint's `assumptions` array.
- `notes` — optional one-paragraph string. If `composed_sprints.notes` is set, surface it here; otherwise add your own one-line note about anything notable in the write, or omit the key.

### Example

```json
{
  "sprints_written": [
    { "path": ".relay/runs/abc123/artifacts/sprints/sprint-0.json", "sprint": 0, "test_count": 4, "task_count": 6, "wave_count": 2 }
  ],
  "total_tests": 4,
  "total_tasks": 6,
  "total_waves": 2,
  "max_wave_width": 4,
  "assumptions_made": [
    "Return 409 Conflict with error code 'EMAIL_TAKEN' for duplicate-email signup."
  ],
  "notes": "Single sprint written under the run dir."
}
```

The example is illustrative only — produce a manifest for THIS run, not these placeholders.
