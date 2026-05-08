import { z } from '@ganderbite/relay-core';

export const TestCaseSchema = z.object({
  id: z
    .string()
    .describe(
      'Provisional id during analysis (e.g. "test-01"). The plan-and-write step finalizes ids as s<sprint>-w<wave>-test<NN>.',
    ),
  name: z
    .string()
    .describe('Imperative test name, e.g. "rejects passwords shorter than 8 characters".'),
  description: z
    .string()
    .describe('What this test verifies and why; one short paragraph.'),
  target_files: z
    .array(
      z.object({
        path: z.string().describe('Repo-relative path to the test file.'),
        action: z.enum(['create', 'update']).describe('Whether the file is created or appended to.'),
      }),
    )
    .min(1)
    .describe('Test files this case adds to or extends.'),
  depends_on: z
    .array(z.string())
    .describe('Other test ids this case relies on (shared fixtures, ordering); usually empty.'),
  input: z
    .string()
    .describe('Concrete input the test exercises (literal value, payload shape, or scenario summary).'),
  output: z
    .string()
    .describe('Expected output, error, status code, or observable side-effect for the given input.'),
  type: z.enum(['unit', 'integration']).describe('unit = isolated, no I/O; integration = real I/O or cross-module.'),
  project_context: z
    .string()
    .describe(
      'Test utilities, conventions, exemplar test files. Empty after analysis; populated by explore-codebase.',
    ),
  verifies_task_ids: z
    .array(z.string())
    .describe(
      'Provisional task ids this test will validate. Used by plan-and-write to colocate tests with their tasks in the same wave.',
    ),
});

export type TestCase = z.infer<typeof TestCaseSchema>;

export const TestsHandoffSchema = z.object({
  feature_name: z.string().describe('Short kebab-case feature identifier.'),
  tests: z.array(TestCaseSchema).describe('Every test case the feature must satisfy.'),
  ambiguities: z
    .array(
      z.object({
        question: z.string(),
        default_assumption: z.string(),
      }),
    )
    .describe('Test-shaping questions the spec leaves open, each with a chosen default.'),
});

export type TestsHandoff = z.infer<typeof TestsHandoffSchema>;
