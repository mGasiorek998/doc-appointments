import { z } from '@ganderbite/relay-core';
import { TestCaseSchema } from './test-case.js';

export const EnrichedTestsHandoffSchema = z.object({
  enriched_tests: z
    .array(TestCaseSchema)
    .describe(
      'Tests from the analyze-spec-tests handoff with project_context populated from the codebase walk. Every test from the input is re-emitted; verifies_task_ids is left untouched (plan-and-write reconciles it against skipped_tasks).',
    ),
});

export type EnrichedTestsHandoff = z.infer<typeof EnrichedTestsHandoffSchema>;
