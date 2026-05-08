import { z } from '@ganderbite/relay-core';

export const TaskDraftSchema = z.object({
  id: z
    .string()
    .describe(
      'Provisional id during analysis (e.g. "task-01"). The plan-and-write step finalizes ids as s<sprint>-w<wave>-t<NN>.',
    ),
  name: z.string().describe('Short imperative task title, e.g. "Add User schema and migration".'),
  description: z.string().describe('What to build and why; one or more paragraphs.'),
  target_files: z
    .array(
      z.object({
        path: z.string().describe('Repo-relative path the task creates, updates, or deletes.'),
        action: z.enum(['create', 'update', 'delete']),
      }),
    )
    .min(1)
    .describe('Files the task writes to.'),
  depends_on: z.array(z.string()).describe('Other task ids this task requires; usually direct upstream tasks only.'),
  input: z
    .string()
    .describe('What the task starts from: prior state of the codebase, prerequisite handoffs, configuration values.'),
  output: z
    .string()
    .describe('Concrete deliverable: the function/module/endpoint that exists after the task is done.'),
  project_context: z
    .string()
    .describe('Concrete paths, named conventions, exemplars. Empty after analysis; populated by explore-codebase.'),
});

export type TaskDraft = z.infer<typeof TaskDraftSchema>;

export const TasksHandoffSchema = z.object({
  feature_name: z.string().describe('Short kebab-case feature identifier; must match the tests handoff.'),
  tasks: z.array(TaskDraftSchema).describe('Every implementation task the feature requires.'),
  ambiguities: z
    .array(
      z.object({
        question: z.string(),
        default_assumption: z.string(),
      }),
    )
    .describe('Implementation questions the spec leaves open, each with a chosen default.'),
});

export type TasksHandoff = z.infer<typeof TasksHandoffSchema>;
