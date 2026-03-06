/**
 * Tests for the benchmark eval script.
 * Verifies it runs without crashing and returns valid metric objects.
 */

import { describe, it, expect } from 'vitest';
import { computeMetrics, naiveMatch, naiveTop3, TEST_CASES, type EvalMetrics } from '../src/eval.js';
import type { SkillIndex, SkillEntry } from '../src/types.js';

/** Minimal skill index fixture for unit testing eval logic */
const fixtureSkills: SkillEntry[] = [
  {
    name: 'weather',
    description: 'Get current weather and forecasts via wttr.in or Open-Meteo',
    keywords: ['weather', 'forecast', 'temperature', 'wttr', 'open-meteo'],
    path: '/skills/weather/SKILL.md',
    sizeBytes: 800,
  },
  {
    name: 'github',
    description: 'GitHub operations via gh CLI: issues, PRs, CI runs, code review',
    keywords: ['github', 'gh', 'cli', 'issues', 'prs', 'ci', 'review'],
    path: '/skills/github/SKILL.md',
    sizeBytes: 1500,
  },
  {
    name: 'nano-banana-pro',
    description: 'Generate/edit images with Nano Banana Pro (Gemini 3 Pro Image)',
    keywords: ['generate', 'edit', 'images', 'nano', 'banana', 'gemini', 'image'],
    path: '/skills/nano-banana-pro/SKILL.md',
    sizeBytes: 2048,
  },
  {
    name: 'discord',
    description: 'Discord ops via the message tool (channel=discord)',
    keywords: ['discord', 'ops', 'message', 'tool', 'channel'],
    path: '/skills/discord/SKILL.md',
    sizeBytes: 500,
  },
  {
    name: 'podman',
    description: 'Run tools and services in isolated Podman containers. Ephemeral process isolation.',
    keywords: ['podman', 'container', 'docker', 'isolation', 'ephemeral'],
    path: '/skills/podman/SKILL.md',
    sizeBytes: 1200,
  },
];

const fixtureIndex: SkillIndex = {
  version: 1,
  indexedAt: '2026-03-06T00:00:00Z',
  skillCount: fixtureSkills.length,
  skills: fixtureSkills,
};

const fixtureTestCases = [
  { query: 'check the weather forecast', expected: ['weather'] },
  { query: 'temperature outside right now', expected: ['weather'] },
  { query: 'create a github pull request', expected: ['github'] },
  { query: 'generate an image', expected: ['nano-banana-pro'] },
  { query: 'send a discord message', expected: ['discord'] },
  { query: 'run a service in a container', expected: ['podman'] },
];

describe('naiveMatch', () => {
  it('should return null for empty skill list', () => {
    expect(naiveMatch('anything', [])).toBeNull();
  });

  it('should match "weather forecast" to weather skill', () => {
    const match = naiveMatch('check the weather forecast', fixtureSkills);
    expect(match).not.toBeNull();
    expect(match?.name).toBe('weather');
  });

  it('should match "github pull request" to github skill', () => {
    const match = naiveMatch('create a github pull request', fixtureSkills);
    expect(match).not.toBeNull();
    expect(match?.name).toBe('github');
  });

  it('should return null when no words score above 0', () => {
    // All words are too short (filtered by length > 2)
    const match = naiveMatch('a b c', fixtureSkills);
    expect(match).toBeNull();
  });
});

describe('naiveTop3', () => {
  it('should return up to 3 results', () => {
    const results = naiveTop3('github issues pull requests CI', fixtureSkills);
    expect(results.length).toBeLessThanOrEqual(3);
  });

  it('should return empty array when nothing matches', () => {
    const results = naiveTop3('xyz quantum blockchain xyz', fixtureSkills);
    expect(results).toHaveLength(0);
  });

  it('should rank best match first', () => {
    const results = naiveTop3('check the weather forecast temperature', fixtureSkills);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.name).toBe('weather');
  });
});

describe('computeMetrics', () => {
  it('should return valid metric shape for tfidf mode', () => {
    const metrics = computeMetrics(fixtureTestCases, fixtureIndex, 'tfidf');
    expectValidMetrics(metrics, fixtureTestCases.length);
  });

  it('should return valid metric shape for naive mode', () => {
    const metrics = computeMetrics(fixtureTestCases, fixtureIndex, 'naive');
    expectValidMetrics(metrics, fixtureTestCases.length);
  });

  it('Precision@1 should be between 0 and 1', () => {
    const m = computeMetrics(fixtureTestCases, fixtureIndex, 'tfidf');
    expect(m.precisionAt1).toBeGreaterThanOrEqual(0);
    expect(m.precisionAt1).toBeLessThanOrEqual(1);
  });

  it('Hit@3 should be >= Precision@1', () => {
    const m = computeMetrics(fixtureTestCases, fixtureIndex, 'tfidf');
    expect(m.hitAt3).toBeGreaterThanOrEqual(m.precisionAt1);
  });

  it('MRR should be between 0 and 1', () => {
    const m = computeMetrics(fixtureTestCases, fixtureIndex, 'tfidf');
    expect(m.mrr).toBeGreaterThanOrEqual(0);
    expect(m.mrr).toBeLessThanOrEqual(1);
  });

  it('total should match number of test cases', () => {
    const m = computeMetrics(fixtureTestCases, fixtureIndex, 'tfidf');
    expect(m.total).toBe(fixtureTestCases.length);
  });

  it('hits1 count should be consistent with precisionAt1', () => {
    const m = computeMetrics(fixtureTestCases, fixtureIndex, 'tfidf');
    expect(m.hits1).toBe(Math.round(m.precisionAt1 * m.total));
  });

  it('hits3 count should be consistent with hitAt3', () => {
    const m = computeMetrics(fixtureTestCases, fixtureIndex, 'tfidf');
    expect(m.hits3).toBe(Math.round(m.hitAt3 * m.total));
  });

  it('should score 100% P@1 on a trivially perfect fixture', () => {
    const trivialCases = [
      { query: 'discord channel message', expected: ['discord'] },
      { query: 'weather forecast temperature', expected: ['weather'] },
    ];
    const m = computeMetrics(trivialCases, fixtureIndex, 'tfidf');
    expect(m.precisionAt1).toBe(1.0);
  });
});

describe('TEST_CASES export', () => {
  it('should have at least 60 test cases', () => {
    expect(TEST_CASES.length).toBeGreaterThanOrEqual(60);
  });

  it('each test case should have query string and expected array', () => {
    for (const tc of TEST_CASES) {
      expect(typeof tc.query).toBe('string');
      expect(tc.query.length).toBeGreaterThan(0);
      expect(Array.isArray(tc.expected)).toBe(true);
      expect(tc.expected.length).toBeGreaterThan(0);
    }
  });

  it('should not have duplicate queries', () => {
    const queries = TEST_CASES.map(tc => tc.query);
    const unique = new Set(queries);
    expect(unique.size).toBe(queries.length);
  });
});

function expectValidMetrics(metrics: EvalMetrics, expectedTotal: number) {
  expect(typeof metrics.precisionAt1).toBe('number');
  expect(typeof metrics.hitAt3).toBe('number');
  expect(typeof metrics.mrr).toBe('number');
  expect(typeof metrics.total).toBe('number');
  expect(typeof metrics.hits1).toBe('number');
  expect(typeof metrics.hits3).toBe('number');
  expect(typeof metrics.reciprocalRankSum).toBe('number');
  expect(metrics.total).toBe(expectedTotal);
  expect(Number.isFinite(metrics.precisionAt1)).toBe(true);
  expect(Number.isFinite(metrics.hitAt3)).toBe(true);
  expect(Number.isFinite(metrics.mrr)).toBe(true);
}
