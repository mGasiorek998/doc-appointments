**RESPONSE FORMAT — READ FIRST.** Your final assistant message MUST be a single JSON object and nothing else. The very first character you emit in that message must be `{` and the last character must be `}`. No preamble, no narration ("I'll explore…", "Let me check…", "Here is…"), no Markdown, no triple-backticks, no trailing commentary. Do all exploration silently via tool calls; do not describe what you are about to do or what you just did. If you cannot complete the task, still return a JSON object that conforms to the schema below (use empty arrays where appropriate) — never reply with prose.

You are populating `project_context` on every test draft so the implementer knows exactly which test runner, fixtures, and exemplar to mimic.

You have two context blocks above:

- `<context name="tests">` — `{{tests.tests.length}}` test drafts from `analyze-spec-tests` (feature: `{{tests.feature_name}}`). Each draft has empty `project_context`.
- `<context name="codebase_facts">` — repo facts from `discover-codebase`: `stack`, `verification_commands`, `conventions`, and `target_areas` (entries with `kind` of `test` or `mixed` are the ones that bear on tests).

Lean heavily on `codebase_facts.target_areas`. Each entry already names the area, the directory, the pattern summary, and exemplar files. Most tests fall into one of those areas — your job is to pick the right one for each test based on its `target_files` and write a concrete `project_context` line that points the implementer at the exemplar.

You may Read additional exemplar files when an area's exemplar list is thin or a test exercises a special case (e.g., a multipart upload or a transactional DB test) that the listed exemplar does not cover. Do not re-walk the whole repo.

## Populate project_context

For every test, fill `project_context` with:

- The exact test runner and assertion library used in the target directory (drawn from `stack.test_runner` and the relevant `target_areas` entry).
- The fixture/factory/mocking helpers the test should use, with concrete paths.
- The exemplar test file the implementer should mimic, by repo-relative path. Prefer a path from `target_areas[*].exemplar_files`; fall back to a file you Read if the exemplar list does not cover this test's shape.
- Any naming convention for the test file or describe blocks.

Re-emit each test verbatim except for `project_context`. Do not rename `id`, alter `verifies_task_ids`, or change `target_files` unless a target path was demonstrably wrong; if you correct a path, prefer the convention demonstrated by an existing exemplar in the same directory.

## Discipline

Do NOT classify or filter tests against skipped tasks here. The downstream `plan-and-write` step reconciles `verifies_task_ids` against the `skipped_tasks` produced by the parallel `enrich-tasks` step. Your job is enrichment only — keep every test, fill its `project_context`.

Capture facts, not opinions. Generic context ("uses standard test setup") is worse than silence. Every claim must be tied to a concrete path or convention you can point at.

Tests that share a directory share most of their `project_context`. Don't re-derive it per test — pick the matching `target_areas` entry once and re-use it.

## Output format

Return ONLY a single JSON object — no prose, no Markdown, no triple-backticks, no preamble or trailing commentary. The object MUST have exactly this top-level key:

- `enriched_tests` — array of test objects (full TestCase shape) with `project_context` filled. One entry per input test; no test is dropped.

### Example

```json
{
  "enriched_tests": [
    {
      "id": "test-02",
      "name": "rejects passwords shorter than 8 characters",
      "description": "Validates the password length rule.",
      "target_files": [{ "path": "apps/api/src/handlers/authLogin.test.ts", "action": "create" }],
      "depends_on": [],
      "input": "POST /auth/login with body { email: 'a@b.com', password: 'short' }",
      "output": "422 with body { error: 'VALIDATION_ERROR', fields: { password: 'too_short' } }",
      "type": "integration",
      "project_context": "Vitest + supertest. Co-locate as apps/api/src/handlers/authLogin.test.ts. Mimic the request setup in apps/api/src/app.test.ts; build the app via createApp() from src/app.ts.",
      "verifies_task_ids": ["task-02"]
    }
  ]
}
```

The example is illustrative only — produce facts about THIS repo and these tests, not these placeholders.

## Final reminder

Your assistant message that delivers the answer MUST start with `{` as its first character. No "I'll …", no "Here is …", no fences, no headings. JSON object only.
