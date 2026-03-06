/**
 * Configuration management for SkillRouter.
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import type { RouterConfig } from './types.js';

/** Default config path. */
export const CONFIG_PATH = join(homedir(), '.skillrouter', 'config.json');

/** Default index path. */
export const INDEX_PATH = join(homedir(), '.skillrouter', 'index.json');

/** Default directories to scan for skills. */
export const DEFAULT_SCAN_DIRS: string[] = [
  '~/.claude/skills',
  '.claude/skills',
  '~/.gemini/skills',
  '~/.openclaw/workspace/skills',
  './skills',
];

/**
 * Load config from disk, falling back to defaults.
 */
export async function loadConfig(): Promise<RouterConfig> {
  const defaults: RouterConfig = {
    scanDirs: DEFAULT_SCAN_DIRS,
    indexPath: INDEX_PATH,
    maxResults: 3,
    autoReindex: true,
  };

  try {
    const content = await readFile(CONFIG_PATH, 'utf-8');
    const saved = JSON.parse(content) as Partial<RouterConfig>;
    return { ...defaults, ...saved };
  } catch {
    return defaults;
  }
}

/**
 * Save config to disk.
 */
export async function saveConfig(config: RouterConfig): Promise<void> {
  await mkdir(dirname(CONFIG_PATH), { recursive: true });
  await writeFile(CONFIG_PATH, JSON.stringify(config, null, 2) + '\n', 'utf-8');
}

/**
 * Add a scan directory to the config.
 */
export async function addScanDir(dir: string): Promise<RouterConfig> {
  const config = await loadConfig();

  if (!config.scanDirs.includes(dir)) {
    config.scanDirs.push(dir);
    await saveConfig(config);
  }

  return config;
}

/**
 * Remove a scan directory from the config.
 */
export async function removeScanDir(dir: string): Promise<RouterConfig> {
  const config = await loadConfig();
  config.scanDirs = config.scanDirs.filter(d => d !== dir);
  await saveConfig(config);
  return config;
}
