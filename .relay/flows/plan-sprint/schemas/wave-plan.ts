import { z } from '@ganderbite/relay-core';

export const WavePlanSchema = z.object({
  sprints: z
    .array(
      z.object({
        sprint: z
          .number()
          .int()
          .min(0)
          .describe(
            'Provisional sprint number within this run, starting at 0. The write-sprints step remaps this to the absolute sprint-<n>.json index on disk.',
          ),
        name: z.string().describe('Short human-readable sprint title.'),
        goal: z
          .string()
          .describe(
            'One-sentence shipping goal for this sprint, copied into the on-disk sprint file. Frames what an implementer should aim to demo at the end.',
          ),
        depends_on_sprints: z
          .array(z.number().int().min(0))
          .optional()
          .describe(
            'Provisional sprint numbers this sprint builds on (within this run). Use only when splitting into multiple sprints; write-sprints translates to absolute on-disk numbers.',
          ),
        waves: z
          .array(
            z.object({
              wave: z.number().int().min(0).describe('Wave index, contiguous from 0 within the sprint.'),
              name: z.string().describe('Short wave label, e.g. "Foundation: schema + validator".'),
              task_assignments: z
                .array(
                  z.object({
                    original_id: z
                      .string()
                      .describe('Provisional id from enriched_tasks (e.g. "task-03").'),
                    finalized_id: z
                      .string()
                      .regex(/^s\d+-w\d+-t\d{2,}$/)
                      .describe('Sprint-scoped id, e.g. "s0-w0-t01". NN is zero-padded to ≥ 2 digits.'),
                    depends_on_finalized: z
                      .array(z.string())
                      .describe(
                        'Re-mapped depends_on referencing finalized task ids only. Every id must resolve to a task in an EARLIER wave (this sprint or a sprint listed in depends_on_sprints).',
                      ),
                  }),
                )
                .describe('Tasks placed into this wave (id-only; full fields are synthesized by compose-sprints).'),
              test_assignments: z
                .array(
                  z.object({
                    original_id: z
                      .string()
                      .describe('Provisional id from enriched_tests (e.g. "test-05").'),
                    finalized_id: z
                      .string()
                      .regex(/^s\d+-w\d+-test\d{2,}$/)
                      .describe('Sprint-scoped id, e.g. "s0-w0-test01". NN is zero-padded to ≥ 2 digits.'),
                    verifies_task_ids_finalized: z
                      .array(z.string())
                      .describe(
                        'Finalized task ids this test verifies; every id MUST reference a task in this same wave (test-colocation rule). May be empty for cross-cutting NFR/logging/telemetry tests.',
                      ),
                  }),
                )
                .describe('Tests placed into this wave (id-only; full fields are synthesized by compose-sprints).'),
            }),
          )
          .min(1)
          .describe('Waves in this sprint, contiguous from 0.'),
      }),
    )
    .min(1)
    .describe('One or more sprints. Numbered 0, 1, 2, … within the run; write-sprints remaps to disk numbers.'),
  assumptions: z
    .array(z.string())
    .describe(
      'Resolved ambiguities (verbatim default_assumption text) and one line per skipped task in the form "Skipping <id> \'<name>\': <reason>". Empty array if none.',
    ),
  dropped_tests: z
    .array(
      z.object({
        original_id: z.string().describe('Provisional test id that was dropped.'),
        reason: z
          .string()
          .describe(
            'Why this test was removed entirely (e.g. "All verifies_task_ids pointed to skipped tasks and target_files already cover the behavior").',
          ),
      }),
    )
    .default([])
    .describe('Tests removed during reconciliation against skipped_tasks. Empty array if no tests were dropped.'),
  notes: z
    .string()
    .optional()
    .describe('Optional one-paragraph note from the planner about anything notable in the wave plan.'),
});

export type WavePlan = z.infer<typeof WavePlanSchema>;
