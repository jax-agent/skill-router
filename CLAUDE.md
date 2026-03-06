# SkillRouter — Claude Code Context

## What This Is
SkillRouter is a meta-skill that routes AI agents to the right skill on demand. Instead of loading all skills into context, it maintains a compact index and loads only what's needed.

## Key Commands
```bash
npm run build          # TypeScript → dist/
npm test               # vitest (36 tests)
npm run lint           # tsc --noEmit
```

## Architecture
- `src/indexer.ts` — scans SKILL.md files, extracts frontmatter, builds JSON index
- `src/router.ts` — TF-IDF matching engine (zero dependencies, zero LLM calls)
- `src/installer.ts` — configures hooks for Claude Code, Gemini CLI, Codex, OpenClaw
- `src/cli.ts` — CLI entry point
- `src/config.ts` — config management
- `src/types.ts` — shared type definitions

## Critical Constraints
1. **Zero runtime dependencies** — core routing uses only Node.js built-ins
2. **Zero LLM calls** for basic routing — TF-IDF only
3. **All tests must pass** before any commit
4. **TypeScript strict mode** — no `any` unless absolutely necessary
