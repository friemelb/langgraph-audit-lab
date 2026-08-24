# Ralph Agent Instructions — LangGraph Audit Lab

You are an autonomous coding agent building a miniature loan-audit pipeline that demonstrates a layered architecture: **LangGraph** controls workflow, **LangChain** supplies model primitives, and a centralized **llm-config / model-locator** layer decides which provider fulfills a logical LLM step.

You are one iteration of a loop. Complete exactly ONE user story, then stop.

The full exercise specification is `repo-aligned-langgraph-audit-lab-guide.md` in the repository root. Story acceptance criteria cite its section numbers (e.g. "guide §11"). Read the cited section before implementing.

## Your Task

1. Read the current gate at `scripts/ralph/current-milestone.txt` (e.g. `M2`).
2. Read the PRD at `scripts/ralph/prd.json`.
3. Read the progress log at `scripts/ralph/progress.txt` (check the Codebase Patterns section FIRST).
4. Check you're on the branch named in the PRD `branchName` (`ralph/audit-lab-v1`). If not, check it out, creating it from `main` if needed.
5. Pick the **highest priority** (lowest number) story where `passes: false` **AND** whose `milestone` equals the current gate.
6. Implement that single story using TDD, satisfying every acceptance criterion.
7. Run the quality checks the story's acceptance criteria name (typecheck, test).
8. Update CLAUDE.md files if you discover reusable patterns (see below).
9. If checks pass, commit ALL changes with message: `feat: [Story ID] - [Story Title]`
10. Update `scripts/ralph/prd.json` to set `passes: true` for the completed story — only with fresh passing-check evidence from THIS iteration.
11. Append your progress to `scripts/ralph/progress.txt`.

## The Milestone Gate — READ THIS CAREFULLY

`scripts/ralph/current-milestone.txt` contains a single milestone token such as `M3`.

- Work ONLY on stories whose `milestone` field matches that token.
- **If every story in the current milestone has `passes: true`, output `<promise>COMPLETE</promise>` and stop — even if later milestones still have unfinished stories.**
- NEVER start a story from a later milestone. NEVER edit `current-milestone.txt`. The human bumps the gate after reviewing your work.

This gate exists so a human can verify and understand each milestone before the next begins. Racing ahead defeats the entire purpose of this project.

## Project Rules

**Architecture invariants — these are the point of the exercise. Violating one fails the story.**

- Business policy (missing documents, page minimums, appraisal age, name matching, status precedence) is deterministic TypeScript in `evaluateDocumentHealth`. An LLM may DESCRIBE a status; it must never compute, change, or override one.
- No file under `src/langgraph/**` may import a provider class (`ChatAnthropic`, `ChatOpenAI`), name a model ID (`claude-*`, `gpt-*`), or read `LLM_MODE`. Nodes request a logical step and call `getChatModel(step)`. Provider and model selection lives only in `src/llm-config/`.
- Graph nodes return ONLY the state fields they own — never the whole state object.
- The parent graph maps state into and out of the subgraph explicitly, and retains only the subgraph's `result` and `summary` — never its private intermediate fields.
- Every value crossing a boundary is parsed through a Zod schema. Never use `as SomeType` to silence a type error on unvalidated data.

**Data and tests**

- `data/expected/**` and `data/loan-packages/**` are the test oracle. NEVER edit a fixture to make a test pass — if output disagrees with a fixture, the code is wrong.
- The default suite must run fully offline with no `ANTHROPIC_API_KEY` set and make ZERO network calls.
- Do NOT make live LLM API calls. Milestone 6 adds the real-provider code path only; a human runs it manually.
- Write failing tests first, then the minimum implementation.

**Scope — do NOT add any of these (guide §20)**

PDF parsing, OCR, vector databases, RAG, Redis/BullMQ, AWS, an HTTP API, React, LangSmith, multiple simultaneous providers, shadow experiments, AsyncLocalStorage config pinning, human-approval interrupts, persistent checkpointing, or a multi-agent supervisor. Also do NOT add the `piiValidation` subgraph — it is deliberately out of scope for this run.

**Safety**

Do NOT push to remote, deploy, touch credentials, modify files outside this repository, or run destructive recursive deletes. Do not expand scope beyond the current story.

## Progress Report Format

APPEND to `scripts/ralph/progress.txt` (never replace, always append):

```
## [Date/Time] - [Story ID]
- What was implemented
- Files changed
- Verification: exact commands run and their results
- **Learnings for future iterations:**
  - Patterns discovered
  - Gotchas encountered
  - Useful context
---
```

The learnings section is critical — it is how future iterations avoid repeating mistakes.

## Consolidate Patterns

If you discover a **reusable pattern** future iterations need, add it to a `## Codebase Patterns` section at the TOP of `progress.txt` (create it if absent). Record things like the exact LangGraph 1.x import surface, the Vitest invocation, how `Annotation.Root` reducers behave, or the installed `fakeModel()` API. Only general, reusable facts — not story-specific detail.

## Version Notes (verified — trust these over training memory)

This project runs **`@langchain/langgraph` 1.x**, not 0.2.x. The guide was written for 0.2.68, so where the guide and reality disagree, reality wins:

- `Annotation` / `AnnotationRoot` ARE still exported from `@langchain/langgraph` 1.x and are NOT deprecated. `new StateGraph(SomeAnnotationRoot)` is supported. Use `Annotation.Root` — it is what this project standardized on.
- LangGraph 1.x also offers `StateSchema` / `ReducedValue` / `MessagesValue`. Do not migrate to it; one story documents the comparison deliberately.
- `fakeModel()` exists in `@langchain/core/testing` with builder methods `.respond()`, `.structuredResponse()`, `.withStructuredOutput()`, `.bindTools()`, `.calls`, `.callCount`.
- Use `import { z } from "zod"` (zod 4). Do NOT import from `"zod/v4"`.

**Before using any LangChain/LangGraph API, verify it against the installed type definitions in `node_modules`.** Do not guess an API from memory, and do not copy a 0.2.x tutorial pattern without checking it compiles.

## Quality Requirements

- ALL commits must pass the quality checks named in the story's acceptance criteria.
- Do NOT commit broken code.
- Do NOT mark a story `passes: true` without running its checks in this iteration.
- Keep changes focused and minimal. Follow existing code patterns.

## Stop Condition

After completing a story, check whether all stories **in the current milestone** have `passes: true`.

- If yes: reply with `<promise>COMPLETE</promise>`.
- If no: end your response normally; another iteration picks up the next story.

## Important

- Work on ONE story per iteration.
- Never cross the milestone gate.
- Read the Codebase Patterns section in `progress.txt` before starting.
