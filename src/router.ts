/**
 * Skill router — matches natural language queries to indexed skills
 * using BM25 scoring with stemming and synonym expansion.
 * Zero dependencies, zero LLM calls.
 */

import { readFile } from 'node:fs/promises';
import type { SkillEntry, SkillIndex, MatchResult } from './types.js';
import { expandHome } from './indexer.js';
import { stem } from './text-utils.js';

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

// Re-export stem so callers can import it from router or text-utils interchangeably
export { stem } from './text-utils.js';

/**
 * Synonym map for query expansion. Applied to query tokens only.
 * Union semantics: original tokens + expansions (no replacement).
 */
const SYNONYMS: Record<string, string[]> = {
  // Email / Google
  'gmail': ['gog', 'google', 'email', 'mail'],
  'email': ['gog', 'himalaya', 'mail', 'imap'],
  'mail': ['email', 'imap', 'smtp'],
  'calendar': ['gog', 'schedule', 'event'],
  'drive': ['gog', 'google', 'storage'],

  // Container / Docker
  'docker': ['podman', 'container', 'image'],
  'container': ['podman', 'docker'],
  'kubernetes': ['podman', 'k8s', 'container'],

  // GitHub / Git
  'pr': ['github', 'pullrequest', 'pull'],
  'pullrequest': ['github', 'pr', 'pull'],
  'ci': ['github', 'actions', 'pipeline'],
  'repo': ['github', 'git', 'repository'],

  // AI / Models
  'gpt': ['openai', 'chatgpt'],
  'chatgpt': ['openai', 'gpt'],
  'whisper': ['openai-whisper', 'transcribe', 'speech'],
  'transcribe': ['openai-whisper', 'whisper', 'speech'],
  'speech': ['sag', 'tts', 'whisper', 'openai-whisper', 'sherpa'],
  'tts': ['sag', 'speech', 'sherpa-onnx-tts'],
  'dalle': ['openai-image-gen', 'image', 'generate'],

  // Browser
  'chrome': ['agent-browser', 'browser', 'web'],
  'browser': ['agent-browser', 'web', 'scrape'],
  'scrape': ['agent-browser', 'web'],
  'selenium': ['agent-browser', 'browser'],

  // Music / Audio
  'spotify': ['spotify-player', 'music', 'play'],
  'sonos': ['sonoscli', 'speaker', 'audio'],
  'music': ['spotify-player', 'sonoscli', 'audio'],
  'hue': ['openhue', 'lights', 'philips'],
  'lights': ['openhue', 'hue'],

  // Photos / Video
  'screenshot': ['peekaboo', 'camsnap', 'capture'],
  'capture': ['camsnap', 'peekaboo', 'screenshot'],
  'camera': ['camsnap', 'peekaboo'],
  'photo': ['camsnap', 'nano-banana-pro', 'image'],
  'video': ['video-frames', 'camsnap', 'ffmpeg'],

  // Notes / Tasks
  'note': ['bear-notes', 'apple-notes', 'obsidian', 'notion'],
  'notes': ['bear-notes', 'apple-notes', 'obsidian', 'notion'],
  'todo': ['things-mac', 'apple-reminders', 'trello'],
  'task': ['things-mac', 'trello', 'apple-reminders'],
  'reminder': ['apple-reminders', 'things-mac'],
  'project': ['trello', 'notion', 'things-mac'],

  // Security / Auth
  'password': ['1password', 'secret', 'credential'],
  'secret': ['1password', 'password', 'credential'],
  'credential': ['1password', 'password', 'secret'],
  'vault': ['1password', 'secret'],

  // Coding / Dev
  'codex': ['coding-agent', 'agent'],
  'claude': ['coding-agent', 'claude-code-workflow'],
  'agent': ['coding-agent', 'claude-code-workflow'],
  'worktree': ['gfork', 'git', 'branch'],
  'fork': ['gfork', 'git', 'branch'],

  // Slack / Discord / Messaging
  'message': ['slack', 'discord', 'imsg'],
  'chat': ['slack', 'discord', 'imsg', 'bluebubbles'],
  'imessage': ['imsg', 'bluebubbles', 'sms'],
  'sms': ['imsg', 'bluebubbles'],

  // Offline / Local
  'offline': ['sherpa-onnx-tts', 'openai-whisper', 'local'],
  'local': ['sherpa-onnx-tts', 'openai-whisper'],
};

/**
 * Expand query tokens with synonyms. Returns original tokens PLUS expansions.
 * Only applied to query tokens — not to indexed terms.
 */
export function expandSynonyms(tokens: string[]): string[] {
  const expanded = new Set(tokens);
  for (const token of tokens) {
    const syns = SYNONYMS[token];
    if (syns) {
      for (const syn of syns) {
        expanded.add(syn);
      }
    }
  }
  return Array.from(expanded);
}

/**
 * Tokenize a string into lowercase keywords, removing stopwords and applying stemming.
 */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1 && !STOPWORDS.has(w))
    .map(w => stem(w));
}

// BM25 parameters
const BM25_K1 = 1.5;
const BM25_B = 0.75;

/**
 * Compute the combined text of a skill for BM25 scoring.
 */
function getSkillText(skill: SkillEntry): string {
  return `${skill.name} ${skill.description} ${skill.keywords.join(' ')}`.toLowerCase();
}

/**
 * Get stemmed tokens from skill text for BM25 scoring.
 * Strips punctuation and applies stemming so document tokens and query tokens
 * use the same normalized forms.
 */
function getSkillTokens(skill: SkillEntry): string[] {
  return getSkillText(skill)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 0)
    .map(w => stem(w));
}

/**
 * Compute average document length across all skills.
 */
function computeAvgDocLen(skills: SkillEntry[]): number {
  if (skills.length === 0) return 1;
  const total = skills.reduce((sum, s) => sum + getSkillTokens(s).length, 0);
  return total / skills.length;
}

/**
 * BM25 IDF: log((N - df + 0.5) / (df + 0.5) + 1)
 * where N = total skills, df = skills containing term.
 * Uses stemmed token sets for consistent matching.
 */
function bm25IDF(term: string, skills: SkillEntry[]): number {
  const N = skills.length;
  const df = skills.filter(s => getSkillTokens(s).includes(term)).length;
  return Math.log((N - df + 0.5) / (df + 0.5) + 1);
}

/**
 * Score a single skill against a query using BM25 with boosting.
 * Compatible interface with original TF-IDF scoreSkill.
 */
function scoreSkill(queryTokens: string[], skill: SkillEntry, allSkills: SkillEntry[]): number {
  const avgdl = computeAvgDocLen(allSkills);
  const docTokens = getSkillTokens(skill);
  const docLen = docTokens.length;

  // Build term frequency map for this document
  const tfMap = new Map<string, number>();
  for (const t of docTokens) {
    tfMap.set(t, (tfMap.get(t) ?? 0) + 1);
  }

  let score = 0;
  const skillNameLower = skill.name.toLowerCase();

  for (const token of queryTokens) {
    const rawTF = tfMap.get(token) ?? 0;

    // BM25 term frequency component
    const numerator = rawTF * (BM25_K1 + 1);
    const denominator = rawTF + BM25_K1 * (1 - BM25_B + BM25_B * (docLen / avgdl));
    const idf = bm25IDF(token, allSkills);

    score += idf * (numerator / (denominator || 1));

    // Boost: exact name match (strong signal)
    if (skillNameLower === token) {
      score += 2.0;
    }

    // Boost: name contains token
    if (skillNameLower.includes(token) && skillNameLower !== token) {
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
 * Tokenize without stemming — returns clean lowercase words with stopwords removed.
 * Used internally so synonym expansion happens on natural-language tokens before stemming.
 */
function tokenizeRaw(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1 && !STOPWORDS.has(w));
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

  // Step 1: raw tokens (no stemming yet) for synonym expansion
  const rawTokens = tokenizeRaw(query);
  if (rawTokens.length === 0) return [];

  // Step 2: expand synonyms on raw tokens (natural-language keys)
  const expandedRaw = expandSynonyms(rawTokens);

  // Step 3: apply stemming to all tokens (original + expanded)
  const queryTokens = [...new Set(expandedRaw.map(t => stem(t)))];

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
