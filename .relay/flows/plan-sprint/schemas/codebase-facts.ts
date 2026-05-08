import { z } from '@ganderbite/relay-core';

/**
 * Pure repo-discovery output: stack, verification commands, conventions, and
 * target areas. Does NOT carry the (large) per-task / per-test enrichment —
 * that work is split into two downstream steps to avoid timing out a single
 * prompt that has to walk the repo AND re-emit every task and test.
 */
export const CodebaseFactsSchema = z.object({
  stack: z.object({
    language: z
      .enum(['typescript', 'javascript', 'python', 'go', 'rust', 'mixed', 'other'])
      .describe('Primary language of the repository.'),
    package_manager: z
      .enum(['pnpm', 'npm', 'yarn', 'uv', 'poetry', 'go', 'cargo', 'other'])
      .describe('Tool used to install dependencies.'),
    frameworks: z.array(z.string()).describe('Concrete framework names, e.g. "nestjs", "next.js".'),
    test_runner: z.string().describe('Exact test runner, e.g. "vitest", "jest", "pytest".'),
    monorepo_layout: z.enum(['single', 'nx', 'turbo', 'pnpm-workspace', 'none']),
  }),
  verification_commands: z.object({
    typecheck: z.string().nullable().describe('Exact typecheck command from manifest scripts, or null.'),
    test: z.string().nullable().describe('Exact test pattern, e.g. "pnpm --filter <pkg> test <path>", or null.'),
    lint: z.string().nullable().describe('Exact lint command, or null.'),
  }),
  conventions: z
    .array(
      z.object({
        topic: z.enum([
          'file_layout',
          'naming',
          'error_handling',
          'logging',
          'testing',
          'dependency_injection',
          'other',
        ]),
        rule: z.string().describe('One sentence stating the convention.'),
        example_file: z.string().describe('Repo-relative path demonstrating the convention.'),
      }),
    )
    .describe('Each convention is tied to a concrete file in the repo. No generic advice.'),
  target_areas: z
    .array(
      z.object({
        area: z.string().describe('Human label, e.g. "api routes" or "vitest unit tests".'),
        directory: z.string().describe('Repo-relative path.'),
        pattern_summary: z.string().describe('How files are organized in this directory, in one sentence.'),
        exemplar_files: z.array(z.string()).describe('Paths the implementer should mimic.'),
        kind: z
          .enum(['source', 'test', 'mixed'])
          .describe('Whether this area holds production code, tests, or both. Drives which downstream step uses it.'),
      }),
    )
    .describe(
      'Distinct directories the feature will touch, drawn from BOTH tests.target_files and tasks.target_files. Each area is consumed by enrich-tasks (kind=source|mixed) or enrich-tests (kind=test|mixed).',
    ),
});

export type CodebaseFacts = z.infer<typeof CodebaseFactsSchema>;
