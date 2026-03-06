# SkillRouter

**One skill to route them all.**

SkillRouter is a meta-skill that gives AI coding agents (Claude Code, Gemini CLI, Codex, OpenClaw) access to unlimited skills without burning context tokens. Instead of loading every skill into the agent's context window, SkillRouter maintains a compact index and loads only the skill you need, when you need it.

<p align="center">
  <img src="docs/architecture.png" alt="SkillRouter Architecture — agents route through a central hub to dynamically load skills on demand" width="800" />
</p>

## The Problem

Every AI agent loads skills into its context window. More skills = more tokens burned before the agent even starts working.

Modern agents (Claude Code, Pi, Codex) already do progressive disclosure — they load name+description (frontmatter) at startup and full skill content on demand. So the real overhead for 62 skills is roughly **~9 KB / ~2,300 tokens** of front matter, not 100KB.

Even so, there are real problems:
- **Context still grows linearly** with skill count — 500 skills means 5× the startup cost
- **No cross-agent routing** — each agent's native skill system only sees its own skills
- **No explicit routing surface** — agents must infer which skill to load from raw descriptions
- **Most sessions use 1-2 skills** — the rest is dead weight at startup

## The Solution

SkillRouter scans all your skills at build time and creates a **compact frontmatter index** (~50 tokens per skill). At session start, only the index is injected. When the agent's task matches a skill, SkillRouter loads **only that skill's full content** on demand.

```
Before: N × full_skill_content in context (grows linearly)
After:  1 × compact_index + 1 × matched_skill (constant)
```

**100 skills? 500 skills? Doesn't matter.** Context cost stays flat.

## How It Works

```
┌─────────────────────────────────────────────────┐
│              Agent Session Starts                │
│                                                  │
│  SessionStart Hook fires                         │
│       ↓                                          │
│  SkillRouter injects compact index (~500 tokens) │
│       ↓                                          │
│  Agent receives task from user                   │
│       ↓                                          │
│  Agent calls: skillrouter find "deploy to fly"   │
│       ↓                                          │
│  SkillRouter matches → returns full SKILL.md     │
│       ↓                                          │
│  Agent executes with full skill context          │
└─────────────────────────────────────────────────┘
```

## Quick Start

### Install

```bash
npm install -g skill-router
```

### Index your skills

```bash
# Scan default skill directories and build the index
skillrouter index

# Or point to a custom directory
skillrouter index --dir ~/.my-skills --dir ./project-skills
```

### Set up the hook (Claude Code)

```bash
# Lean mode (default) — injects ~50 tokens of routing instructions
# Scales to thousands of skills with constant context cost
skillrouter install claude-code

# Catalog mode — injects full skill list (~5 tokens per skill)
# Better for smaller collections where browsability matters
skillrouter install claude-code --catalog
```

This adds a `SessionStart` hook to `~/.claude/settings.json` that runs on every session start.

### Set up the hook (Gemini CLI)

```bash
skillrouter install gemini          # lean mode (default)
skillrouter install gemini --catalog # catalog mode
```

### Manual usage

```bash
# Find the best skill for a task
skillrouter find "generate an image with AI"
# → Returns: nano-banana-pro (score: 0.92)

# Get the full skill content
skillrouter load nano-banana-pro
# → Outputs full SKILL.md content to stdout

# List all indexed skills
skillrouter list

# Show index stats
skillrouter stats
```

## How the Index Works

SkillRouter scans skill directories for `SKILL.md` files and extracts:

1. **Frontmatter** — YAML metadata between `---` markers (name, description)
2. **Keywords** — extracted from the description + first paragraph
3. **File path** — so the full skill can be loaded on demand

The index is stored as a compact JSON file (`~/.skillrouter/index.json`):

```json
{
  "skills": [
    {
      "name": "nano-banana-pro",
      "description": "Generate/edit images with Nano Banana Pro (Gemini 3 Pro Image)",
      "keywords": ["image", "generate", "edit", "gemini", "png", "4k"],
      "path": "/home/user/.claude/skills/nano-banana-pro/SKILL.md"
    }
  ],
  "version": 1,
  "indexed_at": "2026-03-06T10:00:00Z"
}
```

## Routing Algorithm

SkillRouter uses a **zero-dependency, zero-LLM** matching algorithm:

1. **Tokenize** the query into keywords (stopword removal + stemming)
2. **Synonym expansion** — "gmail" → gog, "docker" → podman, etc.
3. **BM25 score** against skill descriptions + keywords (Okapi BM25, industry standard)
4. **Boost** exact name matches (+2.0), name-contains (+0.5), keyword match (+0.3)
5. **Return** top match (or top-N with `--top N`)

No embeddings. No API calls. No vectors. Just fast text matching that works offline.

For advanced users, an optional `--semantic` flag uses the agent's own LLM to pick the best match from the index (costs ~100 tokens).

## Supported Agents

| Agent | Hook Type | Auto-Install |
|-------|-----------|-------------|
| Claude Code | `SessionStart` hook | `skillrouter install claude-code` |
| Gemini CLI | `SessionStart` hook | `skillrouter install gemini` |
| Codex | `AGENTS.md` injection | `skillrouter install codex` |
| OpenClaw | Workspace skill | `skillrouter install openclaw` |
| Pi | Skill injection | `skillrouter install pi` |

## Skill Directory Scanning

SkillRouter scans these directories by default:

```
~/.claude/skills/              # Claude Code user skills
.claude/skills/                # Claude Code project skills
~/.gemini/skills/              # Gemini CLI user skills
~/.openclaw/workspace/skills/  # OpenClaw workspace skills
~/.pi/agent/skills/            # Pi coding agent skills
~/.agents/skills/              # Pi/agent universal skills
./skills/                      # Local project skills
```

Add custom directories:

```bash
skillrouter config add-dir ~/my-custom-skills
```

## Architecture

```
skill-router/
├── src/
│   ├── cli.ts              # CLI entry point
│   ├── indexer.ts           # Scans skills, extracts frontmatter, builds index
│   ├── router.ts            # BM25 matching engine (+ stemming, synonym expansion)
│   ├── installer.ts         # Agent hook configuration
│   ├── hook.ts              # SessionStart hook script (injected into agents)
│   └── types.ts             # Shared type definitions
├── bin/
│   └── skillrouter          # CLI binary
├── package.json
├── tsconfig.json
└── README.md
```

## Configuration

Config is stored at `~/.skillrouter/config.json`:

```json
{
  "scan_dirs": [
    "~/.claude/skills",
    "~/.gemini/skills",
    "~/.openclaw/workspace/skills"
  ],
  "index_path": "~/.skillrouter/index.json",
  "auto_reindex": true,
  "max_results": 3
}
```

## Performance

### Routing Accuracy

> Benchmarked against 62 indexed skills, 130 test queries. Run `skillrouter eval` to reproduce.

| Metric | BM25 + Stemmer + Synonyms | TF-IDF (old) | Naive Baseline |
|--------|--------------------------|--------------|----------------|
| Precision@1 | **91.5%** | 86.9% | 80.8% |
| Hit@3 | **98.5%** | 96.2% | 92.3% |
| MRR | **0.949** | 0.913 | 0.859 |

*Naive baseline: substring match on skill name + description.*

Key improvements from TF-IDF baseline:
- **BM25 scoring** — better term frequency saturation and length normalization
- **Stemming** — "generating" and "images" now match "generate" and "image" indexed terms
- **Synonym expansion** — "Gmail" → `gog`, "docker" → `podman`, "browser" → `agent-browser`

Remaining failure modes:
- **Whisper local vs. cloud** — three near-identical skills with overlapping descriptions
- **Ambiguous action queries** — "scope a project" doesn't clearly signal `dev-process`

### Context Efficiency

| Approach | Context Size | Tokens (est.) |
|----------|-------------|---------------|
| Native agent front matter (all 62 skills) | ~9 KB | ~2,300 |
| SkillRouter catalog mode | ~5.6 KB | ~1,400 |
| SkillRouter lean mode | ~248 bytes | ~62 |

*"Native agent front matter" = what Pi/Claude Code load natively (name+description for all skills). Token estimates: characters ÷ 4.*

- **Lean mode wins by 37×** over native front matter — constant cost regardless of skill count
- **Catalog mode wins by 1.6×** — useful for smaller collections where browsability matters
- **The bigger win** is cross-agent routing and an explicit routing surface, not raw token savings

## Contributing

PRs welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
