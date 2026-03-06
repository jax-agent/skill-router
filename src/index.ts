/**
 * SkillRouter — programmatic API.
 *
 * @example
 * ```ts
 * import { buildIndex, findSkills, loadSkill, generateCatalog } from 'skill-router';
 *
 * const index = await buildIndex(['~/.claude/skills']);
 * const matches = findSkills('generate an image', index);
 * const content = await loadSkill(matches[0].skill.name, index);
 * ```
 */

export { buildIndex, saveIndex, loadIndex, scanDirectory, parseSkillFile, extractFrontmatter, extractKeywords } from './indexer.js';
export { findSkills, loadSkill, generateCatalog, generateLeanContext, tokenize } from './router.js';
export { install } from './installer.js';
export { loadConfig, saveConfig, addScanDir, removeScanDir } from './config.js';
export type { SkillEntry, SkillIndex, RouterConfig, MatchResult, SkillFrontmatter } from './types.js';
