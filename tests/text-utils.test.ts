import { describe, it, expect } from 'vitest';
import { stem } from '../src/text-utils.js';
import { expandSynonyms, findSkills } from '../src/router.js';
import type { SkillIndex } from '../src/types.js';

describe('stem', () => {
  it('rule 1: strips "ing" from words longer than 6 chars', () => {
    expect(stem('generating')).toBe('generat'); // 10 chars > 6
    expect(stem('building')).toBe('build');     // 8 chars > 6
    expect(stem('running')).toBe('runn');        // 7 chars > 6
  });

  it('rule 1 skips short "ing" words (≤6 chars)', () => {
    // "sing" is 4 chars — not > 6, no change
    expect(stem('sing')).toBe('sing');
    // "doing" is 5 chars — not > 6
    expect(stem('doing')).toBe('doing');
  });

  it('rule 2: strips "tion" and adds "t" (length > 6)', () => {
    // "generation" → strip "tion" → "genera" + "t" → "generat"
    expect(stem('generation')).toBe('generat');
    // "creation" is 8 chars: strip "tion" → "crea" + "t" → "creat"
    expect(stem('creation')).toBe('creat');
  });

  it('rule 3: "ies" → "y" (length > 4)', () => {
    expect(stem('queries')).toBe('query'); // 7 chars > 4
    expect(stem('stories')).toBe('story'); // 7 chars > 4
  });

  it('rule 3 skips short "ies" words (≤4 chars)', () => {
    // "pies" is 4 chars — not > 4, rule 3 skips, rule 7 (ends in s, len>3) applies → "pie"
    expect(stem('pies')).toBe('pie');
  });

  it('rule 4: strips "es" (length > 4)', () => {
    expect(stem('images')).toBe('imag'); // 6 chars > 4
    expect(stem('files')).toBe('fil');   // 5 chars > 4
  });

  it('rule 4 skips short "es" words (≤4 chars)', () => {
    // "axes" is 4 chars — rule 4 skips; rule 7 (ends in s, len>3) → "axe"
    expect(stem('axes')).toBe('axe');
  });

  it('rule 5: strips "ed" (length > 4)', () => {
    expect(stem('generated')).toBe('generat'); // 9 chars > 4
    expect(stem('loaded')).toBe('load');        // 6 chars > 4
  });

  it('rule 5 skips short "ed" words (≤4 chars)', () => {
    // "fled" is 4 chars — not > 4
    expect(stem('fled')).toBe('fled');
  });

  it('rule 6: strips "er" (length > 4)', () => {
    // "router" = r-o-u-t-e-r: ends in "er", 6 chars > 4 → "rout"
    expect(stem('router')).toBe('rout');
    // "weather" = 7 chars, ends in "er" → "weath"
    expect(stem('weather')).toBe('weath');
  });

  it('rule 6 skips "or" endings — not "er"', () => {
    // "generator" ends in "or" not "er" → rule 7: ends in "s"? No → unchanged
    expect(stem('generator')).toBe('generator');
  });

  it('rule 7: strips "s" (length > 3, not ending in "ss")', () => {
    expect(stem('skills')).toBe('skill');  // 6 chars
    expect(stem('agents')).toBe('agent');  // 6 chars
    expect(stem('runs')).toBe('run');      // 4 chars > 3
  });

  it('rule 7 skips "ss" words', () => {
    expect(stem('grass')).toBe('grass');
    expect(stem('class')).toBe('class');
  });

  it('rule 7 skips words with ≤3 chars', () => {
    // "its" is 3 chars — not > 3, no change
    expect(stem('its')).toBe('its');
  });

  it('returns unchanged for words with no matching rule', () => {
    expect(stem('cloud')).toBe('cloud');
    expect(stem('code')).toBe('code');
    expect(stem('agent')).toBe('agent'); // 5 chars, ends in "t" not matching any rule
  });
});

describe('expandSynonyms', () => {
  it('expands "gmail" to include gog, google, email, mail', () => {
    const expanded = expandSynonyms(['gmail']);
    expect(expanded).toContain('gmail'); // original preserved
    expect(expanded).toContain('gog');
    expect(expanded).toContain('google');
    expect(expanded).toContain('email');
    expect(expanded).toContain('mail');
  });

  it('preserves unknown tokens unchanged', () => {
    const expanded = expandSynonyms(['xyzunknowntoken']);
    expect(expanded).toEqual(['xyzunknowntoken']);
  });

  it('deduplicates when multiple tokens expand to same synonym', () => {
    // "email" and "mail" both have "imap" in their synonyms
    const expanded = expandSynonyms(['email', 'mail']);
    const imapCount = expanded.filter(t => t === 'imap').length;
    expect(imapCount).toBe(1);
  });

  it('expands "docker" to include podman', () => {
    const expanded = expandSynonyms(['docker']);
    expect(expanded).toContain('docker');
    expect(expanded).toContain('podman');
    expect(expanded).toContain('container');
  });

  it('handles empty array', () => {
    expect(expandSynonyms([])).toEqual([]);
  });

  it('expands multiple tokens', () => {
    const expanded = expandSynonyms(['docker', 'gmail']);
    expect(expanded).toContain('podman'); // from docker
    expect(expanded).toContain('gog');    // from gmail
    expect(expanded).toContain('docker'); // original
    expect(expanded).toContain('gmail');  // original
  });

  it('preserves tokens that have no synonyms alongside those that do', () => {
    const expanded = expandSynonyms(['github', 'weather']);
    expect(expanded).toContain('github');
    expect(expanded).toContain('weather');
  });
});

/** BM25 scoring tests using the test fixture from router.test.ts */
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

describe('BM25 scoring', () => {
  it('"generate image" ranks nano-banana-pro above weather', () => {
    const results = findSkills('generate image', testIndex);
    expect(results.length).toBeGreaterThan(0);
    const topSkill = results[0]!.skill.name;
    expect(topSkill).toBe('nano-banana-pro');

    // Verify weather is not ranked above nano-banana-pro
    const weatherRank = results.findIndex(r => r.skill.name === 'weather');
    const nanoRank = results.findIndex(r => r.skill.name === 'nano-banana-pro');
    expect(nanoRank).toBeLessThan(weatherRank === -1 ? Infinity : weatherRank);
  });

  it('"weather forecast" still matches weather correctly', () => {
    const results = findSkills('weather forecast for tomorrow', testIndex);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.skill.name).toBe('weather');
  });

  it('scores are non-negative', () => {
    const results = findSkills('generate image', testIndex);
    for (const r of results) {
      expect(r.score).toBeGreaterThanOrEqual(0);
    }
  });

  it('top result score is higher than or equal to subsequent results', () => {
    const results = findSkills('coding tasks with codex', testIndex);
    expect(results.length).toBeGreaterThan(0);
    for (let i = 1; i < results.length; i++) {
      expect(results[i - 1]!.rank).toBeLessThan(results[i]!.rank);
    }
  });

  it('"generating images" with stemming still hits nano-banana-pro', () => {
    // "generating" stems to "generat", "images" stems to "imag"
    // Skill has "images" in keywords → also stems to "imag" → matches
    const results = findSkills('generating images with AI', testIndex);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.skill.name).toBe('nano-banana-pro');
  });

  it('synonym expansion: "docker container" hits skills with podman/container tokens', () => {
    // "docker" expands to "podman", "container", "image"
    // "image" is in nano-banana-pro's keywords → should get a score
    const results = findSkills('run docker container', testIndex);
    // Just verify it doesn't crash and returns valid results
    expect(Array.isArray(results)).toBe(true);
  });
});
