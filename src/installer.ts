/**
 * Agent installer — configures hooks for Claude Code, Gemini CLI, Codex, and OpenClaw.
 */

import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Get the absolute path to the skillrouter binary.
 */
function getSkillRouterBin(): string {
  // In production, use the globally installed binary
  return 'skillrouter';
}

/**
 * Read a JSON file, returning an empty object if it doesn't exist.
 */
async function readJsonFile(path: string): Promise<Record<string, unknown>> {
  try {
    const content = await readFile(path, 'utf-8');
    return JSON.parse(content) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/**
 * Write a JSON file, creating parent directories as needed.
 */
async function writeJsonFile(path: string, data: Record<string, unknown>): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(data, null, 2) + '\n', 'utf-8');
}

/**
 * Install SkillRouter hook for Claude Code.
 *
 * Default (lean mode): Injects minimal routing instructions (~50 tokens).
 * With --catalog flag: Injects full skill catalog (~5 tokens/skill).
 *
 * Lean mode scales to thousands of skills with constant context cost.
 */
export async function installClaudeCode(catalog = false): Promise<string> {
  const settingsPath = join(homedir(), '.claude', 'settings.json');
  const settings = await readJsonFile(settingsPath);

  // Initialize hooks structure if needed
  if (!settings.hooks) {
    settings.hooks = {};
  }

  const hooks = settings.hooks as Record<string, unknown[]>;
  if (!hooks.SessionStart) {
    hooks.SessionStart = [];
  }

  const sessionStartHooks = hooks.SessionStart as Array<Record<string, unknown>>;

  // Check if SkillRouter hook already exists
  const existing = sessionStartHooks.find((h: Record<string, unknown>) => {
    const hookList = h.hooks as Array<Record<string, string>> | undefined;
    return hookList?.some(hook => hook.command?.includes('skillrouter'));
  });

  if (existing) {
    return 'SkillRouter hook already installed for Claude Code.';
  }

  // Add the hook — lean mode (default) or catalog mode
  const hookCommand = catalog
    ? `${getSkillRouterBin()} context`
    : `${getSkillRouterBin()} lean-context`;

  sessionStartHooks.push({
    matcher: '',
    hooks: [
      {
        type: 'command',
        command: hookCommand,
      },
    ],
  });

  // Backup existing settings
  try {
    await copyFile(settingsPath, settingsPath + '.bak');
  } catch {
    // No existing file to backup
  }

  await writeJsonFile(settingsPath, settings);

  const mode = catalog ? 'catalog' : 'lean';
  return `✅ Installed SkillRouter hook for Claude Code (${mode} mode).\n   Config: ${settingsPath}\n   Hook: SessionStart → skillrouter ${catalog ? 'context' : 'lean-context'}`;
}

/**
 * Install SkillRouter hook for Gemini CLI.
 *
 * Adds a SessionStart hook to ~/.gemini/settings.json.
 */
export async function installGemini(catalog = false): Promise<string> {
  const settingsPath = join(homedir(), '.gemini', 'settings.json');
  const settings = await readJsonFile(settingsPath);

  if (!settings.hooks) {
    settings.hooks = {};
  }

  const hooks = settings.hooks as Record<string, unknown[]>;
  if (!hooks.SessionStart) {
    hooks.SessionStart = [];
  }

  const sessionStartHooks = hooks.SessionStart as Array<Record<string, unknown>>;

  const existing = sessionStartHooks.find((h: Record<string, unknown>) => {
    const hookList = h.hooks as Array<Record<string, string>> | undefined;
    return hookList?.some(hook => hook.command?.includes('skillrouter'));
  });

  if (existing) {
    return 'SkillRouter hook already installed for Gemini CLI.';
  }

  const hookCommand = catalog
    ? `${getSkillRouterBin()} context`
    : `${getSkillRouterBin()} lean-context`;

  sessionStartHooks.push({
    matcher: '',
    hooks: [
      {
        type: 'command',
        command: hookCommand,
      },
    ],
  });

  try {
    await copyFile(settingsPath, settingsPath + '.bak');
  } catch {
    // No existing file to backup
  }

  await writeJsonFile(settingsPath, settings);

  const mode = catalog ? 'catalog' : 'lean';
  return `✅ Installed SkillRouter hook for Gemini CLI (${mode} mode).\n   Config: ${settingsPath}\n   Hook: SessionStart → skillrouter ${catalog ? 'context' : 'lean-context'}`;
}

/**
 * Install SkillRouter for Codex.
 *
 * Appends routing instructions to AGENTS.md in the current directory.
 */
export async function installCodex(): Promise<string> {
  const agentsPath = join(process.cwd(), 'AGENTS.md');
  let content = '';

  try {
    content = await readFile(agentsPath, 'utf-8');
  } catch {
    // File doesn't exist — we'll create it
  }

  if (content.includes('SkillRouter')) {
    return 'SkillRouter instructions already in AGENTS.md.';
  }

  const snippet = `
## SkillRouter — Dynamic Skill Loading

Instead of loading all skills into context, use SkillRouter to find and load skills on demand.

**To find a skill for your current task:**
\`\`\`bash
skillrouter find "description of what you need"
\`\`\`

**To load a specific skill:**
\`\`\`bash
skillrouter load <skill-name>
\`\`\`

**Available skills:** Run \`skillrouter list\` to see all indexed skills.

Always check SkillRouter before attempting a task that might have a specialized skill.
`;

  content += '\n' + snippet;
  await writeFile(agentsPath, content, 'utf-8');

  return `✅ Added SkillRouter instructions to ${agentsPath}`;
}

/**
 * Install SkillRouter for OpenClaw.
 *
 * Creates a workspace skill entry.
 */
export async function installOpenClaw(): Promise<string> {
  const skillDir = join(homedir(), '.openclaw', 'workspace', 'skills', 'skill-router');
  const skillPath = join(skillDir, 'SKILL.md');

  await mkdir(skillDir, { recursive: true });

  const skillContent = `---
name: skill-router
description: Route to the right skill on demand. Use when you need a specialized skill but don't know which one. Run \`skillrouter find "task description"\` to find matching skills, then \`skillrouter load <name>\` to get full instructions.
---

# SkillRouter

Find and load skills dynamically instead of having them all in context.

## Usage

\`\`\`bash
# Find a skill for your task
skillrouter find "generate an image"

# Load a specific skill
skillrouter load nano-banana-pro

# List all available skills
skillrouter list
\`\`\`

## When to Use

- Before starting any task, check if there's a specialized skill for it
- When you need instructions for a tool you haven't used before
- When the user asks about capabilities you don't have loaded

## How It Works

SkillRouter maintains an index of all installed skills. It matches your query against skill descriptions using keyword matching and returns the best match. The full skill content is loaded on demand — not preloaded into context.
`;

  await writeFile(skillPath, skillContent, 'utf-8');

  return `✅ Created SkillRouter skill for OpenClaw.\n   Path: ${skillPath}`;
}

/**
 * Install SkillRouter for a specific agent.
 */
export async function install(agent: string, catalog = false): Promise<string> {
  switch (agent.toLowerCase().replace(/[\s-]/g, '')) {
    case 'claudecode':
    case 'claude':
      return installClaudeCode(catalog);
    case 'gemini':
    case 'geminicli':
      return installGemini(catalog);
    case 'codex':
      return installCodex();
    case 'openclaw':
      return installOpenClaw();
    default:
      return `Unknown agent: ${agent}\nSupported: claude-code, gemini, codex, openclaw`;
  }
}
