/**
 * Skill router — matches natural language queries to indexed skills
 * using TF-IDF scoring. Zero dependencies, zero LLM calls.
 */

import { readFile } from 'node:fs/promises';
import type { SkillEntry, SkillIndex, MatchResult } from './types.js';
import { expandHome } from './indexer.js';

/** Stopwords to remove from queries (same set as indexer). */
const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
  'should', 'may', 'might', 'shall', 'can', 'need', 'to', 'of', 'in',
  'for', 'on', 'with', 'at', 'by', 'from', 'as', 'into', 'through',
  'and', 'or', 'but', 'if', 'this', 'that', 'it', 'its', 'use', 'using',
  'how', 'what', 'which', 'who', 'where', 'when', 'why', 'i', 'me', 'my',
  'we', 'our', 'you', 'your', 'want', 'like', 'please', 'help',
]);

/**
 * Tokenize a string into lowercase keywords, removing stopwords.
 */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1 && !STOPWORDS.has(w));
}

/**
 * Compute inverse document frequency for a term across skills.
 * IDF = log(N / (1 + df)) where df = number of skills containing the term.
 */
function idf(term: string, skills: SkillEntry[]): number {
  const df = skills.filter(s =>
    s.keywords.includes(term) ||
    s.name.toLowerCase().includes(term) ||
    s.description.toLowerCase().includes(term)
  ).length;

  return Math.log((skills.length + 1) / (1 + df));
}

/**
 * Compute term frequency for a term in a skill's combined text.
 * TF = count(term) / total_terms
 */
function tf(term: string, skill: SkillEntry): number {
  const allText = `${skill.name} ${skill.description} ${skill.keywords.join(' ')}`.toLowerCase();
  const words = allText.split(/\s+/);
  const count = words.filter(w => w === term || w.includes(term)).length;
  return count / (words.length || 1);
}

/**
 * Score a single skill against a query using TF-IDF with boosting.
 */
function scoreSkill(queryTokens: string[], skill: SkillEntry, allSkills: SkillEntry[]): number {
  let score = 0;

  for (const token of queryTokens) {
    const termFreq = tf(token, skill);
    const inverseDocFreq = idf(token, allSkills);
    score += termFreq * inverseDocFreq;

    // Boost: exact name match (strong signal)
    if (skill.name.toLowerCase() === token) {
      score += 2.0;
    }

    // Boost: name contains token
    if (skill.name.toLowerCase().includes(token) && skill.name.toLowerCase() !== token) {
      score += 0.5;
    }

    // Boost: keyword exact match
    if (skill.keywords.includes(token)) {
      score += 0.3;
    }
  }

  return score;
}

/**
 * Find the best matching skills for a natural language query.
 *
 * @param query - Natural language description of what the user needs
 * @param index - The skill index to search
 * @param maxResults - Maximum number of results to return (default: 3)
 * @returns Sorted array of match results, best first
 */
export function findSkills(query: string, index: SkillIndex, maxResults = 3): MatchResult[] {
  if (!query.trim()) return [];
  if (index.skills.length === 0) return [];

  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return [];

  const scored = index.skills.map(skill => ({
    skill,
    score: scoreSkill(queryTokens, skill, index.skills),
  }));

  return scored
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map((r, i) => ({
      skill: r.skill,
      score: Math.min(r.score, 1), // Normalize to 0-1 range for display
      rank: i + 1,
    }));
}

/**
 * Load the full content of a skill by name.
 *
 * @param name - Skill name to load
 * @param index - The skill index
 * @returns Full SKILL.md content, or null if not found
 */
export async function loadSkill(name: string, index: SkillIndex): Promise<string | null> {
  const skill = index.skills.find(
    s => s.name.toLowerCase() === name.toLowerCase()
  );

  if (!skill) return null;

  try {
    return await readFile(expandHome(skill.path), 'utf-8');
  } catch {
    return null;
  }
}

/**
 * Generate lean routing instructions for context injection.
 * Constant size regardless of skill count (~50 tokens).
 * Best for large skill collections (100+ skills).
 */
export function generateLeanContext(index: SkillIndex): string {
  return `# SkillRouter — ${index.skillCount} skills available
Before starting a task, check if there's a specialized skill for it:
\`skillrouter find "description of what you need"\`
To load a matched skill: \`skillrouter load <name>\`
To browse all skills: \`skillrouter list\``;
}

/**
 * Generate a compact skill catalog for context injection.
 * Designed to be minimal — ~5 tokens per skill.
 * Best for smaller collections (<100 skills) where browsability matters.
 */
export function generateCatalog(index: SkillIndex): string {
  if (index.skills.length === 0) {
    return '# SkillRouter — No skills indexed\nRun `skillrouter index` to scan for skills.';
  }

  const lines = [
    `# SkillRouter — ${index.skillCount} skills available`,
    'To load a skill, run: `skillrouter load <name>` or `skillrouter find "<description>"`',
    '',
    '| Skill | Description |',
    '|-------|-------------|',
  ];

  for (const skill of index.skills) {
    // Truncate description for catalog to keep tokens minimal
    const desc = skill.description.length > 80
      ? skill.description.slice(0, 77) + '...'
      : skill.description;
    lines.push(`| ${skill.name} | ${desc} |`);
  }

  return lines.join('\n');
}
