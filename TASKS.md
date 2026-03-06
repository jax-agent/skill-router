# TASKS.md — SkillRouter Build Plan

## 🔴 Blocking (sequential)

### 1. Project scaffolding
- [ ] `package.json` with bin entry, TypeScript config
- [ ] `tsconfig.json` (ES2022, strict, Node)
- [ ] Directory structure: `src/`, `tests/`, `bin/`
- [ ] Build script: `tsc` → `dist/`
- [ ] Test framework: vitest

### 2. Type definitions (`src/types.ts`)
- [ ] `SkillEntry` interface (name, description, keywords, path, size)
- [ ] `SkillIndex` interface (version, indexed_at, skill_count, skills)
- [ ] `RouterConfig` interface (scan_dirs, index_path, max_results)
- [ ] `MatchResult` interface (skill, score, rank)

### 3. Indexer (`src/indexer.ts`)
- [ ] `scanDirectory(dir)` — recursively find SKILL.md files
- [ ] `extractFrontmatter(content)` — parse YAML between `---` markers
- [ ] `extractKeywords(description)` — tokenize + deduplicate + remove stopwords
- [ ] `buildIndex(dirs)` — scan all dirs, extract metadata, write index JSON
- [ ] `loadIndex(path)` — read and validate index file
- [ ] Tests: scan with 0 skills, 1 skill, multiple skills, no frontmatter, nested dirs

### 4. Router (`src/router.ts`)
- [ ] `tokenize(query)` — lowercase, split, remove stopwords
- [ ] `tfidf(query, skills)` — TF-IDF scoring against name + description + keywords
- [ ] `findSkill(query, index, options)` — return top-N matches with scores
- [ ] `loadSkill(name, index)` — read full SKILL.md from disk, return content
- [ ] Tests: exact name match, description match, keyword match, no match, top-N

### 5. CLI (`src/cli.ts`)
- [ ] `skillrouter index [--dir DIR]` — build/rebuild index
- [ ] `skillrouter find <query> [--top N]` — find matching skills
- [ ] `skillrouter load <name>` — output full skill content to stdout
- [ ] `skillrouter list` — list all indexed skills
- [ ] `skillrouter stats` — show index stats
- [ ] `skillrouter context` — output compact catalog for hook injection
- [ ] `skillrouter install <agent>` — configure hook for agent
- [ ] `skillrouter config add-dir <dir>` — add scan directory
- [ ] Tests: CLI integration tests for each command

## 🟢 Non-Blocking (parallelizable after core)

### 6. Hook script (`src/hook.ts`)
- [ ] Standalone script that runs `skillrouter context` and outputs to stdout
- [ ] Handle missing index gracefully (auto-rebuild or helpful error)
- [ ] Works as both Claude Code and Gemini CLI hook

### 7. Installer (`src/installer.ts`)
- [ ] `installClaudeCode()` — add SessionStart hook to `~/.claude/settings.json`
- [ ] `installGemini()` — add SessionStart hook to Gemini CLI config
- [ ] `installCodex()` — append routing instructions to AGENTS.md
- [ ] `installOpenClaw()` — create workspace skill entry
- [ ] Tests: mock filesystem, verify correct JSON/MD modifications
- [ ] Backup existing config before modifying

### 8. Documentation
- [ ] README.md (done — polish after implementation)
- [ ] CONTRIBUTING.md
- [ ] LICENSE (MIT)
- [ ] CLAUDE.md (for Claude Code to understand the project)
- [ ] Inline JSDoc on all public functions

### 9. CI/CD
- [ ] GitHub Actions: test + lint + build
- [ ] npm publish workflow
- [ ] GitHub repo creation under jax-agent org

### 10. OpenClaw Skill wrapper
- [ ] Create `skills/skill-router/SKILL.md` for OpenClaw discovery
- [ ] Register on ClawHub (stretch goal)
