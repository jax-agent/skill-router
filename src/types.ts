/**
 * SkillRouter type definitions.
 * All shared interfaces and types live here — no business logic.
 */

/** A single skill entry in the index. */
export interface SkillEntry {
  /** Unique skill name (from frontmatter or directory name). */
  name: string;
  /** Short description of what the skill does. */
  description: string;
  /** Extracted keywords for matching. */
  keywords: string[];
  /** Absolute path to the SKILL.md file. */
  path: string;
  /** File size in bytes. */
  sizeBytes: number;
}

/** The full skill index stored on disk. */
export interface SkillIndex {
  /** Schema version for forward compatibility. */
  version: number;
  /** ISO-8601 timestamp of when the index was built. */
  indexedAt: string;
  /** Total number of skills in the index. */
  skillCount: number;
  /** All indexed skills. */
  skills: SkillEntry[];
}

/** Configuration for SkillRouter. */
export interface RouterConfig {
  /** Directories to scan for skills. */
  scanDirs: string[];
  /** Path to the index JSON file. */
  indexPath: string;
  /** Maximum number of results to return from find. */
  maxResults: number;
  /** Whether to auto-reindex when the index is stale. */
  autoReindex: boolean;
}

/** A routing match result. */
export interface MatchResult {
  /** The matched skill. */
  skill: SkillEntry;
  /** Match score (0-1, higher is better). */
  score: number;
  /** Rank in results (1-based). */
  rank: number;
}

/** Frontmatter extracted from a SKILL.md file. */
export interface SkillFrontmatter {
  name?: string;
  description?: string;
  [key: string]: unknown;
}
