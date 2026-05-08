import { defineFlow, step, z } from '@ganderbite/relay-core';
import { CodebaseFactsSchema } from './schemas/codebase-facts.js';
import { ComposedSprintsSchema } from './schemas/composed-sprints.js';
import { EnrichedTasksHandoffSchema } from './schemas/enriched-tasks.js';
import { EnrichedTestsHandoffSchema } from './schemas/enriched-tests.js';
import { TasksHandoffSchema } from './schemas/task.js';
import { TestsHandoffSchema } from './schemas/test-case.js';
import { WavePlanSchema } from './schemas/wave-plan.js';

const JSON_ONLY_SYSTEM_PROMPT = [
  'Your final assistant message MUST be exactly one JSON object and nothing else.',
  'The first character you emit in that final message MUST be `{` and the last character MUST be `}`.',
  'Do not emit prose, Markdown, code fences, headings, bullet lists, preambles ("Here is...", "I will..."), or trailing commentary.',
  'Tool calls are permitted for exploration; perform them silently and never narrate intent or results in text.',
  'If you cannot complete the task, still return a valid JSON object that conforms to the requested schema — use empty arrays/strings where appropriate. Never substitute prose for JSON.',
  'Match the schema described in the user prompt exactly; do not invent fields and do not omit required ones.',
].join(' ');

export default defineFlow({
  name: 'plan-sprint',
  version: '0.5.0',
  description:
    'Codebase-first sprint planner: discover-codebase → (analyze-spec-tests ∥ analyze-spec-tasks) → (enrich-tasks ∥ enrich-tests) → plan-waves → compose-sprints → write-sprints. Codebase facts ground spec analysis from the start; sprint files land under the run dir.',
  input: z.object({
    specPath: z
      .string()
      .describe('Filesystem path to the feature specification markdown file (relative to cwd or absolute).'),
  }),
  start: 'discover-codebase',
  steps: {
    'discover-codebase': step.prompt({
      promptFile: 'prompts/03_discover-codebase.md',
      model: 'sonnet',
      tools: ['Read', 'Glob', 'Grep'],
      systemPrompt: JSON_ONLY_SYSTEM_PROMPT,
      output: { handoff: 'codebase_facts', schema: CodebaseFactsSchema },
    }),

    'analyze-spec-tests': step.prompt({
      promptFile: 'prompts/01_analyze-spec-tests.md',
      dependsOn: ['discover-codebase'],
      contextFrom: ['codebase_facts'],
      tools: ['Read'],
      systemPrompt: JSON_ONLY_SYSTEM_PROMPT,
      output: { handoff: 'tests', schema: TestsHandoffSchema },
    }),

    'analyze-spec-tasks': step.prompt({
      promptFile: 'prompts/02_analyze-spec-tasks.md',
      dependsOn: ['discover-codebase'],
      contextFrom: ['codebase_facts'],
      tools: ['Read'],
      systemPrompt: JSON_ONLY_SYSTEM_PROMPT,
      output: { handoff: 'tasks', schema: TasksHandoffSchema },
    }),

    'spec-barrier': step.parallel({
      branches: ['analyze-spec-tests', 'analyze-spec-tasks'],
      dependsOn: ['analyze-spec-tests', 'analyze-spec-tasks'],
    }),

    'enrich-tasks': step.prompt({
      promptFile: 'prompts/04_enrich-tasks.md',
      model: 'sonnet',
      dependsOn: ['spec-barrier'],
      contextFrom: ['tasks', 'codebase_facts'],
      tools: ['Read', 'Glob', 'Grep'],
      systemPrompt: JSON_ONLY_SYSTEM_PROMPT,
      output: { handoff: 'enriched_tasks', schema: EnrichedTasksHandoffSchema },
    }),

    'enrich-tests': step.prompt({
      promptFile: 'prompts/05_enrich-tests.md',
      model: 'sonnet',
      dependsOn: ['spec-barrier'],
      contextFrom: ['tests', 'codebase_facts'],
      tools: ['Read', 'Glob', 'Grep'],
      systemPrompt: JSON_ONLY_SYSTEM_PROMPT,
      output: { handoff: 'enriched_tests', schema: EnrichedTestsHandoffSchema },
    }),

    'enrichment-barrier': step.parallel({
      branches: ['enrich-tasks', 'enrich-tests'],
      dependsOn: ['enrich-tasks', 'enrich-tests'],
    }),

    'plan-waves': step.prompt({
      promptFile: 'prompts/06_plan-waves.md',
      model: 'sonnet',
      dependsOn: ['enrichment-barrier'],
      contextFrom: ['tests', 'tasks', 'enriched_tasks', 'enriched_tests', 'codebase_facts'],
      tools: ['Read'],
      timeoutMs: 1_200_000,
      systemPrompt: JSON_ONLY_SYSTEM_PROMPT,
      output: { handoff: 'wave_plan', schema: WavePlanSchema },
    }),

    'compose-sprints': step.prompt({
      promptFile: 'prompts/07_compose-sprints.md',
      model: 'opus',
      dependsOn: ['plan-waves'],
      timeoutMs: 1_200_000,
      contextFrom: ['wave_plan', 'enriched_tasks', 'enriched_tests', 'codebase_facts'],
      tools: ['Read', 'Glob', 'Grep'],
      systemPrompt: JSON_ONLY_SYSTEM_PROMPT,
      output: { handoff: 'composed_sprints', schema: ComposedSprintsSchema },
    }),

    'write-sprints': step.prompt({
      promptFile: 'prompts/08_write-sprints.md',
      model: 'sonnet',
      dependsOn: ['compose-sprints'],
      contextFrom: ['composed_sprints'],
      tools: ['Bash', 'Write'],
      systemPrompt: JSON_ONLY_SYSTEM_PROMPT,
      timeoutMs: 1_200_000,
      output: { handoff: 'plan' },
    }),
  },
});
