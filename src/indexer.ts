/**
 * Skill indexer — scans directories for SKILL.md files, extracts frontmatter,
 * and builds a compact JSON index for fast routing.
 */

import { readdir, readFile, stat, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname, basename, resolve } from 'node:path';
import { homedir } from 'node:os';
import type { SkillEntry, SkillIndex, SkillFrontmatter } from './types.js';
import { stem } from './text-utils.js';

/** English stopwords to filter from keyword extraction. */
const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
  'should', 'may', 'might', 'shall', 'can', 'need', 'dare', 'ought',
  'used', 'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by', 'from',
  'as', 'into', 'through', 'during', 'before', 'after', 'above', 'below',
  'between', 'out', 'off', 'over', 'under', 'again', 'further', 'then',
  'once', 'here', 'there', 'when', 'where', 'why', 'how', 'all', 'each',
  'every', 'both', 'few', 'more', 'most', 'other', 'some', 'such', 'no',
  'nor', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very',
  'just', 'because', 'but', 'and', 'or', 'if', 'while', 'although',
  'this', 'that', 'these', 'those', 'it', 'its', 'use', 'using', 'when',
]);

/** Maximum description length in the index. */
const MAX_DESCRIPTION_LENGTH = 200;

/**
 * Expand ~ to home directory in a path.
 */
export function expandHome(p: string): string {
  if (p.startsWith('~/') || p === '~') {
    return join(homedir(), p.slice(1));
  }
  return p;
}

/**
 * Extract YAML frontmatter from a SKILL.md file.
 * Looks for content between --- markers at the start of the file.
 */
export function extractFrontmatter(content: string): SkillFrontmatter {
  const lines = content.split('\n');
  if (lines[0]?.trim() !== '---') return {};

  const endIndex = lines.indexOf('---', 1);
  if (endIndex === -1) return {};

  const yamlBlock = lines.slice(1, endIndex).join('\n');
  const result: SkillFrontmatter = {};

  // Simple YAML parser for flat key: value pairs (no dependency needed)
  for (const line of yamlBlock.split('\n')) {
    const match = line.match(/^(\w[\w-]*)\s*:\s*(.+)$/);
    if (match) {
      const [, key, value] = match;
      // Strip quotes if present
      result[key!] = value!.replace(/^["']|["']$/g, '').trim();
    }
  }

  return result;
}

/**
 * Extract keywords from text by tokenizing, lowercasing, removing stopwords, and stemming.
 * Stemming is applied so indexed terms and query terms use the same stems.
 */
export function extractKeywords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOPWORDS.has(w))
    .map(w => stem(w));

  return [...new Set(words)];
}

/**
 * Get the first meaningful paragraph from a SKILL.md (after frontmatter).
 */
function getFirstParagraph(content: string): string {
  const lines = content.split('\n');
  let start = 0;

  // Skip frontmatter
  if (lines[0]?.trim() === '---') {
    const endIndex = lines.indexOf('---', 1);
    if (endIndex !== -1) start = endIndex + 1;
  }

  // Skip empty lines and headers, find first paragraph
  for (let i = start; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (line && !line.startsWith('#') && !line.startsWith('```')) {
      return line;
    }
  }

  return '';
}

/**
 * Recursively scan a directory for SKILL.md files.
 */
export async function scanDirectory(dir: string): Promise<string[]> {
  const expanded = expandHome(dir);
  const results: string[] = [];

  try {
    const entries = await readdir(expanded, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = join(expanded, entry.name);

      if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
        // Check for SKILL.md directly in this subdirectory
        const skillPath = join(fullPath, 'SKILL.md');
        try {
          await stat(skillPath);
          results.push(skillPath);
        } catch {
          // No SKILL.md here, recurse deeper
          const nested = await scanDirectory(fullPath);
          results.push(...nested);
        }
      }
    }
  } catch {
    // Directory doesn't exist or isn't readable — skip silently
  }

  return results;
}

/**
 * Parse a single SKILL.md file into a SkillEntry.
 */
export async function parseSkillFile(skillPath: string): Promise<SkillEntry | null> {
  try {
    const content = await readFile(skillPath, 'utf-8');
    const fileStats = await stat(skillPath);
    const frontmatter = extractFrontmatter(content);

    // Derive name: frontmatter > parent directory name
    const name = (frontmatter.name as string) || basename(dirname(skillPath));

    // Derive description: frontmatter > first paragraph
    let description = (frontmatter.description as string) || getFirstParagraph(content);
    if (description.length > MAX_DESCRIPTION_LENGTH) {
      description = description.slice(0, MAX_DESCRIPTION_LENGTH - 3) + '...';
    }

    if (!description) {
      description = `Skill: ${name}`;
    }

    // Build keywords from name + description
    const keywords = extractKeywords(`${name} ${description}`);

    return {
      name,
      description,
      keywords,
      path: resolve(skillPath),
      sizeBytes: fileStats.size,
    };
  } catch {
    return null;
  }
}

/**
 * Build a complete skill index from multiple directories.
 */
export async function buildIndex(dirs: string[]): Promise<SkillIndex> {
  const allPaths: string[] = [];

  for (const dir of dirs) {
    const paths = await scanDirectory(dir);
    allPaths.push(...paths);
  }

  // Deduplicate by skill name (last-scanned wins)
  const skillMap = new Map<string, SkillEntry>();

  for (const skillPath of allPaths) {
    const entry = await parseSkillFile(skillPath);
    if (entry) {
      skillMap.set(entry.name, entry);
    }
  }

  const skills = Array.from(skillMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  return {
    version: 1,
    indexedAt: new Date().toISOString(),
    skillCount: skills.length,
    skills,
  };
}

/**
 * Save an index to disk.
 */
export async function saveIndex(index: SkillIndex, indexPath: string): Promise<void> {
  const expanded = expandHome(indexPath);
  await mkdir(dirname(expanded), { recursive: true });
  await writeFile(expanded, JSON.stringify(index, null, 2), 'utf-8');
}

/**
 * Load an index from disk.
 */
export async function loadIndex(indexPath: string): Promise<SkillIndex | null> {
  try {
    const expanded = expandHome(indexPath);
    const content = await readFile(expanded, 'utf-8');
    const index = JSON.parse(content) as SkillIndex;

    if (!index.version || !Array.isArray(index.skills)) {
      return null;
    }

    return index;
  } catch {
    return null;
  }
}
