#!/usr/bin/env node

/**
 * SkillRouter CLI — one skill to route them all.
 *
 * Usage:
 *   skillrouter index [--dir DIR]     Build/rebuild the skill index
 *   skillrouter find <query>          Find matching skills for a task
 *   skillrouter load <name>           Output full skill content to stdout
 *   skillrouter list                  List all indexed skills
 *   skillrouter stats                 Show index statistics
 *   skillrouter context               Output compact catalog (for hooks)
 *   skillrouter install <agent>       Configure hook for an agent
 *   skillrouter config add-dir <dir>  Add a scan directory
 */

import { buildIndex, saveIndex, loadIndex } from './indexer.js';
import { findSkills, loadSkill, generateCatalog, generateLeanContext } from './router.js';
import { install } from './installer.js';
import { loadConfig, addScanDir, INDEX_PATH } from './config.js';
import { runEval } from './eval.js';

const args = process.argv.slice(2);
const command = args[0];

async function getIndex() {
  const config = await loadConfig();
  let index = await loadIndex(config.indexPath);

  if (!index && config.autoReindex) {
    // Auto-build index on first use
    process.stderr.write('No index found. Building...\n');
    index = await buildIndex(config.scanDirs);
    await saveIndex(index, config.indexPath);
    process.stderr.write(`Indexed ${index.skillCount} skills.\n`);
  }

  if (!index) {
    process.stderr.write('No index found. Run `skillrouter index` first.\n');
    process.exit(1);
  }

  return index;
}

async function main() {
  switch (command) {
    case 'index': {
      const config = await loadConfig();

      // Parse --dir flags
      const extraDirs: string[] = [];
      for (let i = 1; i < args.length; i++) {
        if (args[i] === '--dir' && args[i + 1]) {
          extraDirs.push(args[i + 1]!);
          i++;
        }
      }

      const scanDirs = [...config.scanDirs, ...extraDirs];
      console.error(`Scanning ${scanDirs.length} directories...`);

      const index = await buildIndex(scanDirs);
      await saveIndex(index, config.indexPath);

      console.log(`✅ Indexed ${index.skillCount} skills.`);
      for (const skill of index.skills) {
        console.log(`   ${skill.name} — ${skill.description.slice(0, 60)}`);
      }
      break;
    }

    case 'find': {
      const query = args.slice(1).join(' ');
      if (!query) {
        console.error('Usage: skillrouter find <query>');
        process.exit(1);
      }

      const index = await getIndex();
      const config = await loadConfig();
      const results = findSkills(query, index, config.maxResults);

      if (results.length === 0) {
        console.log('No matching skills found.');
        break;
      }

      for (const r of results) {
        console.log(`${r.rank}. ${r.skill.name} (score: ${r.score.toFixed(2)})`);
        console.log(`   ${r.skill.description}`);
        console.log();
      }
      break;
    }

    case 'load': {
      const name = args[1];
      if (!name) {
        console.error('Usage: skillrouter load <name>');
        process.exit(1);
      }

      const index = await getIndex();
      const content = await loadSkill(name, index);

      if (!content) {
        console.error(`Skill not found: ${name}`);
        console.error(`Available: ${index.skills.map(s => s.name).join(', ')}`);
        process.exit(1);
      }

      // Output to stdout for agent consumption
      process.stdout.write(content);
      break;
    }

    case 'list': {
      const index = await getIndex();

      console.log(`Skills (${index.skillCount}):\n`);
      for (const skill of index.skills) {
        console.log(`  ${skill.name.padEnd(25)} ${skill.description.slice(0, 60)}`);
      }
      break;
    }

    case 'stats': {
      const index = await getIndex();
      const config = await loadConfig();
      const totalSize = index.skills.reduce((sum, s) => sum + s.sizeBytes, 0);
      const catalogTokens = Math.ceil(generateCatalog(index).length / 4); // rough token estimate

      console.log('SkillRouter Index Stats');
      console.log('──────────────────────');
      console.log(`Skills indexed:     ${index.skillCount}`);
      console.log(`Total skill size:   ${(totalSize / 1024).toFixed(1)} KB`);
      console.log(`Catalog tokens:     ~${catalogTokens} (injected per session)`);
      console.log(`Token savings:      ~${Math.ceil(totalSize / 4)} tokens NOT loaded`);
      console.log(`Index built:        ${index.indexedAt}`);
      console.log(`Index path:         ${config.indexPath}`);
      console.log(`Scan directories:   ${config.scanDirs.length}`);
      for (const dir of config.scanDirs) {
        console.log(`  - ${dir}`);
      }
      break;
    }

    case 'context': {
      // Hook output — full catalog to stdout
      const index = await getIndex();
      process.stdout.write(generateCatalog(index));
      break;
    }

    case 'lean-context': {
      // Hook output — minimal routing instructions (constant size)
      const index = await getIndex();
      process.stdout.write(generateLeanContext(index));
      break;
    }

    case 'install': {
      const agent = args[1];
      if (!agent) {
        console.error('Usage: skillrouter install <agent>');
        console.error('Agents: claude-code, gemini, codex, openclaw, pi');
        process.exit(1);
      }

      const catalog = args.includes('--catalog');
      const result = await install(agent, catalog);
      console.log(result);
      break;
    }

    case 'eval': {
      await runEval();
      break;
    }

    case 'config': {
      const subcommand = args[1];

      if (subcommand === 'add-dir') {
        const dir = args[2];
        if (!dir) {
          console.error('Usage: skillrouter config add-dir <directory>');
          process.exit(1);
        }
        const config = await addScanDir(dir);
        console.log(`✅ Added ${dir} to scan directories.`);
        console.log(`Directories: ${config.scanDirs.join(', ')}`);
      } else {
        const config = await loadConfig();
        console.log(JSON.stringify(config, null, 2));
      }
      break;
    }

    case '--version':
    case '-v':
      console.log('skill-router 0.1.0');
      break;

    case '--help':
    case '-h':
    case undefined:
      console.log(`
SkillRouter — One skill to route them all.

Usage:
  skillrouter index [--dir DIR]      Build/rebuild the skill index
  skillrouter find <query>           Find matching skills for a task
  skillrouter load <name>            Load full skill content
  skillrouter list                   List all indexed skills
  skillrouter stats                  Show index statistics
  skillrouter context                Output compact catalog (for hooks)
  skillrouter eval                   Run benchmark eval (Precision@1, Hit@3, MRR)
  skillrouter install <agent>        Configure hook (claude-code|gemini|codex|openclaw|pi)
  skillrouter config [add-dir DIR]   View/edit configuration
  skillrouter --version              Show version
`);
      break;

    default:
      console.error(`Unknown command: ${command}`);
      console.error('Run `skillrouter --help` for usage.');
      process.exit(1);
  }
}

main().catch(err => {
  console.error('Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
