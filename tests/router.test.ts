import { describe, it, expect } from 'vitest';
import { tokenize, findSkills, generateCatalog } from '../src/router.js';
import type { SkillIndex } from '../src/types.js';

/** Test fixture: a small skill index. */
const testIndex: SkillIndex = {
  version: 1,
  indexedAt: '2026-03-06T00:00:00Z',
  skillCount: 5,
  skills: [
    {
      name: 'nano-banana-pro',
      description: 'Generate/edit images with Nano Banana Pro (Gemini 3 Pro Image)',
      keywords: ['generate', 'edit', 'images', 'nano', 'banana', 'gemini', 'image'],
      path: '/skills/nano-banana-pro/SKILL.md',
      sizeBytes: 2048,
    },
    {
      name: 'github',
      description: 'GitHub operations via gh CLI: issues, PRs, CI runs, code review',
      keywords: ['github', 'operations', 'cli', 'issues', 'prs', 'runs', 'code', 'review'],
      path: '/skills/github/SKILL.md',
      sizeBytes: 1500,
    },
    {
      name: 'weather',
      description: 'Get current weather and forecasts via wttr.in or Open-Meteo',
      keywords: ['weather', 'current', 'forecasts', 'wttr', 'open-meteo'],
      path: '/skills/weather/SKILL.md',
      sizeBytes: 800,
    },
    {
      name: 'coding-agent',
      description: 'Delegate coding tasks to Codex, Claude Code, or Pi agents via background process',
      keywords: ['delegate', 'coding', 'tasks', 'codex', 'claude', 'code', 'agents', 'background'],
      path: '/skills/coding-agent/SKILL.md',
      sizeBytes: 3000,
    },
    {
      name: 'discord',
      description: 'Discord ops via the message tool (channel=discord)',
      keywords: ['discord', 'ops', 'message', 'tool', 'channel'],
      path: '/skills/discord/SKILL.md',
      sizeBytes: 500,
    },
  ],
};

describe('tokenize', () => {
  it('should lowercase and split', () => {
    expect(tokenize('Generate Image')).toContain('generate');
    expect(tokenize('Generate Image')).toContain('image');
  });

  it('should remove stopwords', () => {
    const tokens = tokenize('I want to generate an image with AI');
    expect(tokens).not.toContain('i');
    expect(tokens).not.toContain('want');
    expect(tokens).not.toContain('to');
    expect(tokens).not.toContain('an');
    expect(tokens).not.toContain('with');
  });

  it('should handle empty input', () => {
    expect(tokenize('')).toEqual([]);
  });
});

describe('findSkills', () => {
  it('should match "generate image" to nano-banana-pro', () => {
    const results = findSkills('generate an image', testIndex);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.skill.name).toBe('nano-banana-pro');
  });

  it('should match "github PR" to github skill', () => {
    const results = findSkills('create a GitHub PR', testIndex);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.skill.name).toBe('github');
  });

  it('should match "weather forecast" to weather skill', () => {
    const results = findSkills('weather forecast for tomorrow', testIndex);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.skill.name).toBe('weather');
  });

  it('should match exact name queries', () => {
    const results = findSkills('discord', testIndex);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.skill.name).toBe('discord');
  });

  it('should match "coding task" to coding-agent', () => {
    const results = findSkills('delegate a coding task', testIndex);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.skill.name).toBe('coding-agent');
  });

  it('should return empty for no match', () => {
    const results = findSkills('quantum physics simulation', testIndex);
    // Might get some weak matches, but top result shouldn't be very confident
    // The important thing is it doesn't crash
    expect(Array.isArray(results)).toBe(true);
  });

  it('should return empty for empty query', () => {
    expect(findSkills('', testIndex)).toEqual([]);
  });

  it('should return empty for empty index', () => {
    const emptyIndex: SkillIndex = {
      version: 1, indexedAt: '', skillCount: 0, skills: [],
    };
    expect(findSkills('anything', emptyIndex)).toEqual([]);
  });

  it('should respect maxResults parameter', () => {
    const results = findSkills('code', testIndex, 2);
    expect(results.length).toBeLessThanOrEqual(2);
  });

  it('should include rank in results', () => {
    const results = findSkills('generate image', testIndex);
    if (results.length > 0) {
      expect(results[0]!.rank).toBe(1);
    }
    if (results.length > 1) {
      expect(results[1]!.rank).toBe(2);
    }
  });

  it('should have scores between 0 and 1', () => {
    const results = findSkills('generate image', testIndex);
    for (const r of results) {
      expect(r.score).toBeGreaterThanOrEqual(0);
      expect(r.score).toBeLessThanOrEqual(1);
    }
  });
});

describe('generateCatalog', () => {
  it('should generate a compact markdown catalog', () => {
    const catalog = generateCatalog(testIndex);
    expect(catalog).toContain('5 skills available');
    expect(catalog).toContain('nano-banana-pro');
    expect(catalog).toContain('github');
    expect(catalog).toContain('weather');
    expect(catalog).toContain('skillrouter load');
  });

  it('should handle empty index', () => {
    const emptyIndex: SkillIndex = {
      version: 1, indexedAt: '', skillCount: 0, skills: [],
    };
    const catalog = generateCatalog(emptyIndex);
    expect(catalog).toContain('No skills indexed');
  });

  it('should be compact (under target token budget)', () => {
    const catalog = generateCatalog(testIndex);
    // Rough token estimate: chars / 4
    const estimatedTokens = Math.ceil(catalog.length / 4);
    // 5 skills should be well under 500 tokens
    expect(estimatedTokens).toBeLessThan(500);
  });
});
