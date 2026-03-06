/**
 * Tests for the agent installer — focuses on Pi agent support.
 * Uses a real temp directory to mock the filesystem.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir, homedir } from 'node:os';

// We'll test installPi indirectly by pointing it at a temp dir.
// To avoid touching real ~/.pi/, we test the logic via install() with a mock.

const TEST_HOME = join(tmpdir(), 'skillrouter-installer-test-' + Date.now());

// Patch homedir before importing installer (must happen before the module loads)
vi.mock('node:os', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:os')>();
  return {
    ...actual,
    homedir: () => TEST_HOME,
  };
});

// Import after mock is set up
const { installPi, install } = await import('../src/installer.js');

beforeEach(async () => {
  await mkdir(TEST_HOME, { recursive: true });
});

afterEach(async () => {
  await rm(TEST_HOME, { recursive: true, force: true });
});

describe('installPi', () => {
  it('should create the skill directory and SKILL.md', async () => {
    const result = await installPi();

    const skillPath = join(TEST_HOME, '.pi', 'agent', 'skills', 'skill-router', 'SKILL.md');
    const content = await readFile(skillPath, 'utf-8');

    expect(result).toContain('✅ Installed SkillRouter skill for Pi');
    expect(result).toContain(skillPath);
    expect(content).toContain('name: skill-router');
    expect(content).toContain('skillrouter find');
    expect(content).toContain('skillrouter load');
  });

  it('should write valid SKILL.md frontmatter', async () => {
    await installPi();

    const skillPath = join(TEST_HOME, '.pi', 'agent', 'skills', 'skill-router', 'SKILL.md');
    const content = await readFile(skillPath, 'utf-8');

    expect(content).toMatch(/^---\n/);
    expect(content).toContain('name: skill-router');
    expect(content).toContain('description:');
    expect(content).toContain('---');
  });

  it('should mention cross-agent directories in SKILL.md content', async () => {
    await installPi();

    const skillPath = join(TEST_HOME, '.pi', 'agent', 'skills', 'skill-router', 'SKILL.md');
    const content = await readFile(skillPath, 'utf-8');

    expect(content).toContain('~/.pi/agent/skills/');
    expect(content).toContain('~/.openclaw/workspace/skills/');
    expect(content).toContain('~/.claude/skills/');
  });

  it('should create ~/.pi/agent/settings.json with extra dirs if not exists', async () => {
    await installPi();

    const settingsPath = join(TEST_HOME, '.pi', 'agent', 'settings.json');
    const content = await readFile(settingsPath, 'utf-8');
    const settings = JSON.parse(content);

    expect(settings.skills).toContain('~/.openclaw/workspace/skills');
    expect(settings.skills).toContain('~/.claude/skills');
  });

  it('should not duplicate dirs in settings.json on second run', async () => {
    await installPi();
    await installPi();

    const settingsPath = join(TEST_HOME, '.pi', 'agent', 'settings.json');
    const content = await readFile(settingsPath, 'utf-8');
    const settings = JSON.parse(content);

    const openclawCount = (settings.skills as string[]).filter(
      (d: string) => d === '~/.openclaw/workspace/skills'
    ).length;
    expect(openclawCount).toBe(1);
  });

  it('should note added dirs in the return message', async () => {
    const result = await installPi();
    expect(result).toContain('Also added OpenClaw + Claude Code skill dirs');
  });

  it('should not note added dirs if already present', async () => {
    await installPi(); // first run adds dirs
    const result = await installPi(); // second run — dirs already there
    // The SKILL.md is already there but that's fine; dirs shouldn't be re-added
    expect(result).not.toContain('Also added');
  });
});

describe('install() routing for Pi', () => {
  it('should route "pi" to installPi', async () => {
    const result = await install('pi');
    expect(result).toContain('✅ Installed SkillRouter skill for Pi');
  });

  it('should return error for unknown agent', async () => {
    const result = await install('unknown-agent-xyz');
    expect(result).toContain('Unknown agent');
    expect(result).toContain('pi');
  });
});
