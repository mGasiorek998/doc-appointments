import { z } from '@ganderbite/relay-core';

const TaskTargetFileSchema = z.object({
  path: z.string().describe('Repo-relative path the task creates, updates, or deletes.'),
  action: z.enum(['create', 'update', 'delete']),
});

const TestTargetFileSchema = z.object({
  path: z.string().describe('Repo-relative path to the test file.'),
  action: z.enum(['create', 'update']).describe('Whether the file is created or appended to.'),
});

export const SprintTaskSchema = z.object({
  id: z
    .string()
    .regex(/^s\d+-w\d+-t\d{2,}$/)
    .describe('Sprint-scoped id, e.g. "s0-w0-t01". Must match the finalized_id assigned by plan-waves.'),
  name: z.string().describe('Short imperative task title (≤ 80 chars).'),
  description: z
    .string()
    .describe(
      'What to build and why; one or more paragraphs. Carry over from enriched_tasks. If a task description rests on an assumption, restate it inline.',
    ),
  project_context: z
    .string()
    .describe(
      'Concrete paths, named conventions, exemplars. Carried over verbatim from the matching enriched_tasks entry.',
    ),
  target_files: z.array(TaskTargetFileSchema).min(1).describe('Files the task writes to.'),
  depends_on: z
    .array(z.string())
    .describe(
      'Other task ids this task requires; must use finalized ids from plan-waves. Every id must resolve to a task in an EARLIER wave.',
    ),
  acceptance_criteria: z
    .array(z.string())
    .min(1)
    .describe(
      'Measurable bullets, one per colocated test (in the same wave) that verifies this task. Each bullet states the observable behavior.',
    ),
  verification_commands: z
    .array(z.string())
    .describe(
      'Commands the implementer runs to prove the task is done. Sourced from codebase_facts.verification_commands so they actually exist in this repo. May be empty only for pure docs/config tasks.',
    ),
  references: z
    .array(z.string())
    .describe(
      'Repo-relative paths to exemplar files (and optionally URLs) the implementer should mimic. Drawn from codebase_facts.target_areas.',
    ),
});

export type SprintTask = z.infer<typeof SprintTaskSchema>;

export const SprintTestSchema = z.object({
  id: z
    .string()
    .regex(/^s\d+-w\d+-test\d{2,}$/)
    .describe('Sprint-scoped id, e.g. "s0-w0-test01". Must match the finalized_id assigned by plan-waves.'),
  name: z.string().describe('Imperative test name. Carried over from enriched_tests.'),
  description: z.string().describe('What the test verifies and why; carried over from enriched_tests.'),
  type: z.enum(['unit', 'integration']).describe('Carried over from enriched_tests.'),
  target_files: z.array(TestTargetFileSchema).min(1).describe('Test files this case adds to or creates.'),
  depends_on: z
    .array(z.string())
    .describe('Other test ids this test relies on for shared fixtures; usually empty. Carried over from enriched_tests.'),
  input: z.string().describe('Concrete input the test exercises. Carried over from enriched_tests.'),
  output: z.string().describe('Expected output, error, status code, or side-effect. Carried over from enriched_tests.'),
  project_context: z
    .string()
    .describe(
      'Test runner, fixtures, exemplar paths. Carried over verbatim from the matching enriched_tests entry.',
    ),
  verifies_task_ids: z
    .array(z.string())
    .describe(
      'Finalized task ids this test validates; every id MUST reference a task in the same wave. May be empty only for cross-cutting tests (logging, telemetry, NFR).',
    ),
});

export type SprintTest = z.infer<typeof SprintTestSchema>;

export const ComposedSprintsSchema = z.object({
  sprints: z
    .array(
      z.object({
        sprint: z
          .number()
          .int()
          .min(0)
          .describe(
            'Provisional sprint number within this run, mirrors the value from wave_plan. write-sprints remaps to the absolute on-disk number.',
          ),
        name: z.string().describe('Short human-readable sprint title.'),
        goal: z.string().describe('One-sentence shipping goal for this sprint, written into the on-disk file.'),
        feature_source: z
          .string()
          .describe(
            'Path to the feature spec this sprint came from (the input.specPath of the run). Use "inline" if the spec was pasted rather than read from a file.',
          ),
        assumptions: z
          .array(z.string())
          .describe(
            'Per-sprint assumption strings. Copy from wave_plan.assumptions; if the planner produced multiple sprints, replicate the global list on each (the validator does not require them to differ).',
          ),
        depends_on_sprints: z
          .array(z.number().int().min(0))
          .optional()
          .describe(
            'Provisional sprint numbers this one builds on; carried over from wave_plan. write-sprints translates to absolute disk numbers.',
          ),
        notes: z.string().optional().describe('Optional free-form notes for the implementing team.'),
        waves: z
          .array(
            z.object({
              wave: z.number().int().min(0).describe('Wave index, contiguous from 0 within the sprint.'),
              name: z.string().describe('Short wave label.'),
              tests: z.array(SprintTestSchema).describe('Tests for this wave; emitted before tasks per TDD convention.'),
              tasks: z.array(SprintTaskSchema).describe('Tasks for this wave, fully populated to the sprint-planner Task schema.'),
            }),
          )
          .min(1)
          .describe('Waves in this sprint, contiguous from 0; mirror the structure from wave_plan.'),
      }),
    )
    .min(1)
    .describe('Complete sprint objects ready to serialize to disk.'),
  notes: z
    .string()
    .optional()
    .describe('Optional one-paragraph cross-sprint note from the composer for the user-facing manifest.'),
});

export type ComposedSprints = z.infer<typeof ComposedSprintsSchema>;
