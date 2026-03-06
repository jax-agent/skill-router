import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  extractFrontmatter,
  extractKeywords,
  scanDirectory,
  parseSkillFile,
  buildIndex,
  saveIndex,
  loadIndex,
} from '../src/indexer.js';

const TEST_DIR = join(tmpdir(), 'skillrouter-test-' + Date.now());

beforeEach(async () => {
  await mkdir(TEST_DIR, { recursive: true });
});

afterEach(async () => {
  await rm(TEST_DIR, { recursive: true, force: true });
});

describe('extractFrontmatter', () => {
  it('should extract name and description from YAML frontmatter', () => {
    const content = `---
name: test-skill
description: A test skill for testing
---

# Test Skill

Some content here.`;

    const fm = extractFrontmatter(content);
    expect(fm.name).toBe('test-skill');
    expect(fm.description).toBe('A test skill for testing');
  });

  it('should return empty object for content without frontmatter', () => {
    const content = '# Just a Header\n\nSome content.';
    const fm = extractFrontmatter(content);
    expect(fm).toEqual({});
  });

  it('should return empty object for malformed frontmatter (no closing ---)', () => {
    const content = '---\nname: broken\nSome content without closing.';
    const fm = extractFrontmatter(content);
    expect(fm).toEqual({});
  });

  it('should strip quotes from values', () => {
    const content = `---
name: "quoted-name"
description: 'single quoted'
---`;

    const fm = extractFrontmatter(content);
    expect(fm.name).toBe('quoted-name');
    expect(fm.description).toBe('single quoted');
  });
});

describe('extractKeywords', () => {
  it('should tokenize and remove stopwords', () => {
    const kw = extractKeywords('Generate images with the AI model');
    // With stemming applied: "generate" stays (length ≤ 6 for "ing" rule, but "generate" doesn't end in "ing")
    // "images" → stem → "imag" (strip "es", length > 4)
    // "model" stays
    expect(kw).toContain('generate');
    expect(kw).toContain('imag'); // stemmed form of "images"
    expect(kw).toContain('model');
    expect(kw).not.toContain('with');
    expect(kw).not.toContain('the');
  });

  it('should deduplicate keywords', () => {
    const kw = extractKeywords('image image image generation');
    const imageCount = kw.filter(k => k === 'image').length;
    expect(imageCount).toBe(1);
  });

  it('should filter short words', () => {
    const kw = extractKeywords('a b cd efg');
    expect(kw).not.toContain('a');
    expect(kw).not.toContain('b');
    expect(kw).not.toContain('cd');
    expect(kw).toContain('efg');
  });
});

describe('scanDirectory', () => {
  it('should find SKILL.md files in subdirectories', async () => {
    const skillDir = join(TEST_DIR, 'my-skill');
    await mkdir(skillDir, { recursive: true });
    await writeFile(join(skillDir, 'SKILL.md'), '---\nname: my-skill\n---\n# My Skill');

    const paths = await scanDirectory(TEST_DIR);
    expect(paths).toHaveLength(1);
    expect(paths[0]).toContain('SKILL.md');
  });

  it('should return empty array for non-existent directory', async () => {
    const paths = await scanDirectory('/nonexistent/path/12345');
    expect(paths).toEqual([]);
  });

  it('should find nested SKILL.md files', async () => {
    const dir1 = join(TEST_DIR, 'skill-a');
    const dir2 = join(TEST_DIR, 'category', 'skill-b');
    await mkdir(dir1, { recursive: true });
    await mkdir(dir2, { recursive: true });
    await writeFile(join(dir1, 'SKILL.md'), '---\nname: a\n---');
    await writeFile(join(dir2, 'SKILL.md'), '---\nname: b\n---');

    const paths = await scanDirectory(TEST_DIR);
    expect(paths).toHaveLength(2);
  });

  it('should skip hidden directories', async () => {
    const hidden = join(TEST_DIR, '.hidden-skill');
    await mkdir(hidden, { recursive: true });
    await writeFile(join(hidden, 'SKILL.md'), '---\nname: hidden\n---');

    const paths = await scanDirectory(TEST_DIR);
    expect(paths).toEqual([]);
  });
});

describe('parseSkillFile', () => {
  it('should parse a well-formed SKILL.md', async () => {
    const skillDir = join(TEST_DIR, 'good-skill');
    await mkdir(skillDir, { recursive: true });
    const skillPath = join(skillDir, 'SKILL.md');
    await writeFile(skillPath, `---
name: good-skill
description: Does good things well
---

# Good Skill

This skill does good things.`);

    const entry = await parseSkillFile(skillPath);
    expect(entry).not.toBeNull();
    expect(entry!.name).toBe('good-skill');
    expect(entry!.description).toBe('Does good things well');
    expect(entry!.keywords).toContain('good-skill');
    expect(entry!.sizeBytes).toBeGreaterThan(0);
  });

  it('should fall back to directory name when no frontmatter name', async () => {
    const skillDir = join(TEST_DIR, 'dir-name-skill');
    await mkdir(skillDir, { recursive: true });
    const skillPath = join(skillDir, 'SKILL.md');
    await writeFile(skillPath, '# A skill with no frontmatter\n\nSome description here.');

    const entry = await parseSkillFile(skillPath);
    expect(entry).not.toBeNull();
    expect(entry!.name).toBe('dir-name-skill');
  });

  it('should return null for unreadable file', async () => {
    const entry = await parseSkillFile('/nonexistent/SKILL.md');
    expect(entry).toBeNull();
  });
});

describe('buildIndex', () => {
  it('should build an index from multiple directories', async () => {
    const dir1 = join(TEST_DIR, 'dir1', 'skill-a');
    const dir2 = join(TEST_DIR, 'dir2', 'skill-b');
    await mkdir(dir1, { recursive: true });
    await mkdir(dir2, { recursive: true });
    await writeFile(join(dir1, 'SKILL.md'), '---\nname: alpha\ndescription: First skill\n---');
    await writeFile(join(dir2, 'SKILL.md'), '---\nname: beta\ndescription: Second skill\n---');

    const index = await buildIndex([join(TEST_DIR, 'dir1'), join(TEST_DIR, 'dir2')]);
    expect(index.version).toBe(1);
    expect(index.skillCount).toBe(2);
    expect(index.skills.map(s => s.name)).toContain('alpha');
    expect(index.skills.map(s => s.name)).toContain('beta');
  });

  it('should deduplicate skills by name (last wins)', async () => {
    const dir1 = join(TEST_DIR, 'dup1', 'same');
    const dir2 = join(TEST_DIR, 'dup2', 'same');
    await mkdir(dir1, { recursive: true });
    await mkdir(dir2, { recursive: true });
    await writeFile(join(dir1, 'SKILL.md'), '---\nname: same\ndescription: First version\n---');
    await writeFile(join(dir2, 'SKILL.md'), '---\nname: same\ndescription: Second version\n---');

    const index = await buildIndex([join(TEST_DIR, 'dup1'), join(TEST_DIR, 'dup2')]);
    expect(index.skillCount).toBe(1);
    expect(index.skills[0]!.description).toBe('Second version');
  });

  it('should return empty index for empty directories', async () => {
    const index = await buildIndex([join(TEST_DIR, 'empty')]);
    expect(index.skillCount).toBe(0);
    expect(index.skills).toEqual([]);
  });
});

describe('saveIndex / loadIndex', () => {
  it('should round-trip an index through save and load', async () => {
    const indexPath = join(TEST_DIR, 'test-index.json');
    const index = {
      version: 1,
      indexedAt: '2026-03-06T00:00:00Z',
      skillCount: 1,
      skills: [{
        name: 'test',
        description: 'A test',
        keywords: ['test'],
        path: '/tmp/test/SKILL.md',
        sizeBytes: 100,
      }],
    };

    await saveIndex(index, indexPath);
    const loaded = await loadIndex(indexPath);
    expect(loaded).toEqual(index);
  });

  it('should return null for missing index', async () => {
    const loaded = await loadIndex(join(TEST_DIR, 'nonexistent.json'));
    expect(loaded).toBeNull();
  });
});
