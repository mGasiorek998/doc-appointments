import { z } from '@ganderbite/relay-core';
import { TaskDraftSchema } from './task.js';

export const SkippedTaskSchema = z.object({
  id: z.string().describe('The provisional task id (e.g. "task-01") that is being dropped.'),
  name: z.string().describe('The task name from the analyze-spec-tasks handoff, copied verbatim.'),
  reason: z
    .string()
    .describe(
      'Why this task is fully satisfied by the existing codebase. Cite the concrete behavior already in place.',
    ),
  evidence_files: z
    .array(z.string())
    .min(1)
    .describe('Repo-relative paths that already implement this task. At least one file path is required.'),
});

export type SkippedTask = z.infer<typeof SkippedTaskSchema>;

export const EnrichedTasksHandoffSchema = z.object({
  enriched_tasks: z
    .array(TaskDraftSchema)
    .describe(
      'Tasks from the analyze-spec-tasks handoff with project_context populated from the codebase walk. Tasks fully implemented in the repo are dropped here and reported in skipped_tasks instead. Partially-done tasks remain, with project_context noting what already exists and what is left.',
    ),
  skipped_tasks: z
    .array(SkippedTaskSchema)
    .describe(
      'Tasks dropped from enriched_tasks because the repo already satisfies them end-to-end. Empty array if every task still has work remaining.',
    ),
});

export type EnrichedTasksHandoff = z.infer<typeof EnrichedTasksHandoffSchema>;
