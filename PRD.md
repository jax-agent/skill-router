# SkillRouter — Product Requirements Document

**Version:** 1.0
**Date:** 2026-03-06
**Status:** READY FOR BUILD

---

## 1. Goal

Build an open-source meta-skill that routes AI coding agents to the right skill on demand, eliminating the need to load all skills into context.

## 2. Success Criteria

- [ ] CLI tool (`skillrouter`) that indexes skills from multiple directories
- [ ] TF-IDF router that matches natural language queries to skills with >90% accuracy on common tasks
- [ ] SessionStart hook for Claude Code that injects compact index
- [ ] SessionStart hook for Gemini CLI that injects compact index
- [ ] AGENTS.md snippet for Codex
- [ ] OpenClaw workspace skill integration
- [ ] Index stays under 500 tokens for 100 skills
- [ ] Zero external dependencies for core routing (no LLM calls, no embeddings, no network)
- [ ] Full test suite (BDD/TDD)
- [ ] Published to npm as `skill-router`
- [ ] Published to GitHub as open source (MIT)
- [ ] README with clear install + usage docs

## 3. Anti-Goals

- NOT a skill marketplace or registry (ClawHub does that)
- NOT rewriting or modifying existing skills
- NOT an AI agent — just plumbing
- NOT requiring an LLM for basic routing (optional semantic mode only)
- NOT replacing agent-native skill systems — augmenting them

## 4. User Flows

### Flow 1: First-time setup
1. User installs: `npm install -g skill-router`
2. User runs: `skillrouter index`
3. SkillRouter scans default directories, finds N skills, builds index
4. User runs: `skillrouter install claude-code`
5. SkillRouter adds SessionStart hook to `~/.claude/settings.json`
6. Done — next Claude Code session auto-loads the index

### Flow 2: Agent session with routing
1. Agent starts → SessionStart hook fires
2. Hook runs `skillrouter context` → outputs compact skill catalog to stdout
3. Agent receives catalog as context: "Available skills: [name: desc, ...]"
4. User asks: "generate an image of a sunset"
5. Agent recognizes it needs a skill → runs `skillrouter find "generate image"`
6. SkillRouter returns: skill name + full SKILL.md content
7. Agent uses the skill to complete the task

### Flow 3: Manual skill lookup
1. User runs: `skillrouter find "deploy to fly.io"`
2. Output: matched skill name, score, description
3. User runs: `skillrouter load fly-deploy`
4. Output: full SKILL.md content to stdout

### Flow 4: Re-indexing after adding skills
1. User adds new skill to `~/.claude/skills/new-skill/SKILL.md`
2. User runs: `skillrouter index` (or auto-reindex on next session start)
3. New skill appears in the index

## 5. Edge Cases

- **No skills found**: Print helpful message pointing to skill directories
- **Multiple matches with similar scores**: Return top-N (default 3) with scores
- **Skill has no frontmatter**: Fall back to filename + first paragraph extraction
- **Skill directory doesn't exist**: Skip silently, warn in verbose mode
- **Corrupt index file**: Rebuild automatically
- **Very long skill descriptions**: Truncate to 200 chars in index
- **Duplicate skill names across directories**: Last-scanned wins, warn user
- **Agent calls `find` with empty query**: Return error message
- **Hook output exceeds reasonable size**: Cap index injection at 2000 tokens

## 6. System Requirements

- Node.js 18+
- TypeScript
- Zero runtime dependencies for core (only dev deps for build/test)
- Works on macOS, Linux, Windows
- Index file: JSON, human-readable
- CLI: single binary via `bin` field in package.json

## 7. Index Format

```json
{
  "version": 1,
  "indexed_at": "ISO-8601",
  "skill_count": 42,
  "skills": [
    {
      "name": "nano-banana-pro",
      "description": "Generate/edit images with Nano Banana Pro",
      "keywords": ["image", "generate", "edit", "png"],
      "path": "/absolute/path/to/SKILL.md",
      "size_bytes": 2048
    }
  ]
}
```

## 8. Hook Context Output Format

When injected via SessionStart, the output should be a compact, agent-readable catalog:

```
# SkillRouter — Available Skills (42 indexed)
To use a skill, run: skillrouter load <name>

| Name | Description |
|------|-------------|
| nano-banana-pro | Generate/edit images with Nano Banana Pro |
| github | GitHub operations via gh CLI |
| weather | Get weather and forecasts |
...
```

This format is ~5 tokens per skill. 100 skills = ~500 tokens.
