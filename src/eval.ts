/**
 * SkillRouter Benchmark Eval
 *
 * Measures routing accuracy (Precision@1, Hit@3, MRR) against the live index.
 * Also runs a naive substring baseline for comparison.
 *
 * Usage: skillrouter eval
 */

import { loadIndex } from './indexer.js';
import { findSkills } from './router.js';
import { loadConfig } from './config.js';
import type { SkillEntry, SkillIndex } from './types.js';

export interface EvalMetrics {
  precisionAt1: number;
  hitAt3: number;
  mrr: number;
  total: number;
  hits1: number;
  hits3: number;
  reciprocalRankSum: number;
}

export interface TestCase {
  query: string;
  /** Expected skill name(s) — first is primary, rest are acceptable alternatives */
  expected: string[];
}

/** Test cases covering diverse query types across 62 indexed skills */
export const TEST_CASES: TestCase[] = [
  // 1password
  { query: 'retrieve a secret from 1password', expected: ['1password'] },
  { query: 'set up op CLI password manager', expected: ['1password'] },
  { query: 'inject credentials from password vault', expected: ['1password'] },

  // agent-browser
  { query: 'automate a browser to fill out a form', expected: ['agent-browser'] },
  { query: 'take a screenshot of a web page', expected: ['agent-browser', 'peekaboo', 'camsnap'] },
  { query: 'navigate to a URL and extract data', expected: ['agent-browser'] },

  // apple-notes
  { query: 'create a note in Apple Notes', expected: ['apple-notes'] },
  { query: 'search my Apple Notes on mac', expected: ['apple-notes'] },

  // apple-reminders
  { query: 'add a reminder in Apple Reminders', expected: ['apple-reminders'] },
  { query: 'list my reminders on macOS', expected: ['apple-reminders'] },

  // bear-notes
  { query: 'create a note in Bear', expected: ['bear-notes'] },
  { query: 'search Bear notes with grizzly', expected: ['bear-notes'] },

  // blogwatcher
  { query: 'monitor an RSS feed for updates', expected: ['blogwatcher'] },
  { query: 'watch a blog for new posts', expected: ['blogwatcher'] },

  // blucli
  { query: 'control BluOS audio playback', expected: ['blucli'] },
  { query: 'group BluOS speakers', expected: ['blucli'] },

  // bluebubbles
  { query: 'send an iMessage via BlueBubbles', expected: ['bluebubbles', 'imsg'] },
  { query: 'manage messages with BlueBubbles server', expected: ['bluebubbles'] },

  // camsnap
  { query: 'capture a frame from an RTSP camera', expected: ['camsnap'] },
  { query: 'take a clip from an ONVIF security camera', expected: ['camsnap'] },

  // canvas
  { query: 'display HTML on an OpenClaw node', expected: ['canvas'] },
  { query: 'show a web page on a connected Mac app', expected: ['canvas'] },

  // claude-code-workflow
  { query: 'delegate a coding task to Claude Code', expected: ['claude-code-workflow', 'coding-agent'] },
  { query: 'spin up a Claude Code session with tmux', expected: ['claude-code-workflow'] },

  // clawhub
  { query: 'search and install skills from ClawHub', expected: ['clawhub'] },
  { query: 'publish a skill to the ClawHub registry', expected: ['clawhub'] },

  // coding-agent
  { query: 'spawn a Codex coding agent in background', expected: ['coding-agent'] },
  { query: 'delegate feature implementation to an AI agent', expected: ['coding-agent', 'claude-code-workflow'] },

  // dev-process
  { query: 'write a PRD before starting a new feature', expected: ['dev-process'] },
  { query: 'scope a project before writing code', expected: ['dev-process'] },

  // discord
  { query: 'send a message to a Discord channel', expected: ['discord'] },
  { query: 'create a Discord thread', expected: ['discord'] },

  // eightctl
  { query: 'set sleep pod temperature with Eight Sleep', expected: ['eightctl'] },
  { query: 'control my Eight Sleep bed', expected: ['eightctl'] },

  // gemini
  { query: 'use Gemini CLI to summarize a document', expected: ['gemini'] },
  { query: 'run a one-shot query with Gemini', expected: ['gemini'] },

  // gfork
  { query: 'create an isolated git clone for parallel agent work', expected: ['gfork'] },
  { query: 'spin up a sandboxed worktree for a feature branch', expected: ['gfork'] },

  // gh-issues
  { query: 'fetch GitHub issues and spawn agents to fix them', expected: ['gh-issues'] },
  { query: 'monitor pull request review comments on GitHub', expected: ['gh-issues', 'github'] },

  // gifgrep
  { query: 'search for a GIF and download it', expected: ['gifgrep'] },
  { query: 'find animated GIFs with a CLI tool', expected: ['gifgrep'] },

  // github
  { query: 'create a GitHub pull request', expected: ['github'] },
  { query: 'check CI status on a GitHub repo', expected: ['github'] },
  { query: 'list open issues on GitHub', expected: ['github', 'gh-issues'] },

  // gog
  { query: 'send an email via Gmail', expected: ['gog'] },
  { query: 'create a Google Calendar event', expected: ['gog'] },
  { query: 'search Google Drive files', expected: ['gog'] },

  // goplaces
  { query: 'search for nearby restaurants with Google Places', expected: ['goplaces'] },
  { query: 'find coffee shops using Places API', expected: ['goplaces'] },

  // healthcheck
  { query: 'audit server security and firewall settings', expected: ['healthcheck'] },
  { query: 'harden SSH configuration on a Linux box', expected: ['healthcheck'] },

  // himalaya
  { query: 'list emails via IMAP with himalaya', expected: ['himalaya'] },
  { query: 'send email from the terminal using SMTP', expected: ['himalaya'] },

  // imsg
  { query: 'send an iMessage from the command line', expected: ['imsg', 'bluebubbles'] },
  { query: 'list SMS chat history on mac', expected: ['imsg'] },

  // jtbd
  { query: 'define Jobs to Be Done before designing a UI', expected: ['jtbd'] },
  { query: 'run a JTBD framework analysis for a feature', expected: ['jtbd'] },

  // mcporter
  { query: 'list and call MCP servers', expected: ['mcporter'] },
  { query: 'configure an MCP tool with mcporter', expected: ['mcporter'] },

  // model-usage
  { query: 'check per-model token cost usage', expected: ['model-usage'] },
  { query: 'summarize AI model spending with CodexBar', expected: ['model-usage'] },

  // nano-banana-pro
  { query: 'generate an image with Gemini', expected: ['nano-banana-pro', 'openai-image-gen'] },
  { query: 'edit an existing image using AI', expected: ['nano-banana-pro'] },
  { query: 'create a 4K image with Nano Banana Pro', expected: ['nano-banana-pro'] },

  // nano-pdf
  { query: 'edit a PDF with natural language instructions', expected: ['nano-pdf'] },
  { query: 'redact text in a PDF file', expected: ['nano-pdf'] },

  // notion
  { query: 'create a Notion page in a database', expected: ['notion'] },
  { query: 'query Notion blocks via API', expected: ['notion'] },

  // obsidian
  { query: 'open an Obsidian vault and search notes', expected: ['obsidian'] },
  { query: 'create a markdown note in Obsidian', expected: ['obsidian'] },

  // openai-image-gen
  { query: 'batch generate images with OpenAI DALL-E', expected: ['openai-image-gen', 'nano-banana-pro'] },
  { query: 'generate images via OpenAI Images API', expected: ['openai-image-gen'] },

  // openai-whisper
  { query: 'transcribe audio locally with Whisper offline', expected: ['openai-whisper', 'sherpa-onnx-tts'] },
  { query: 'speech to text with local Whisper CLI', expected: ['openai-whisper'] },

  // openai-whisper-api
  { query: 'transcribe audio via OpenAI API', expected: ['openai-whisper-api'] },
  { query: 'use Whisper cloud API to convert speech to text', expected: ['openai-whisper-api', 'openai-whisper'] },

  // openhue
  { query: 'turn on Philips Hue lights', expected: ['openhue'] },
  { query: 'set a Hue light scene', expected: ['openhue'] },

  // oracle
  { query: 'bundle files into a prompt with oracle CLI', expected: ['oracle'] },
  { query: 'best practices for oracle prompt bundling', expected: ['oracle'] },

  // ordercli
  { query: 'check my Foodora order history', expected: ['ordercli'] },
  { query: 'track an active food delivery order', expected: ['ordercli'] },

  // peekaboo
  { query: 'capture a macOS UI screenshot with Peekaboo', expected: ['peekaboo'] },
  { query: 'automate macOS interface with screen capture', expected: ['peekaboo', 'agent-browser'] },

  // podman
  { query: 'run a service in an isolated Podman container', expected: ['podman'] },
  { query: 'start a database in a container without Docker', expected: ['podman'] },

  // ralph-loop
  { query: 'generate a Ralph Wiggum agent loop bash script', expected: ['ralph-loop'] },
  { query: 'create an AI planning and building loop with PROMPT.md', expected: ['ralph-loop'] },

  // research-methodology
  { query: 'research best practices before building a feature', expected: ['research-methodology'] },
  { query: 'run an architectural research spike', expected: ['research-methodology'] },

  // sag
  { query: 'text to speech with ElevenLabs on mac', expected: ['sag'] },
  { query: 'convert text to audio using say-style CLI', expected: ['sag', 'sherpa-onnx-tts'] },

  // session-logs
  { query: 'search my past agent session logs', expected: ['session-logs'] },
  { query: 'analyze conversation history from older sessions', expected: ['session-logs'] },

  // sherpa-onnx-tts
  { query: 'generate speech from text offline without cloud', expected: ['sherpa-onnx-tts'] },
  { query: 'local text to speech with sherpa onnx', expected: ['sherpa-onnx-tts'] },

  // skill-creator
  { query: 'create a new AgentSkill with SKILL.md', expected: ['skill-creator'] },
  { query: 'package a skill for distribution', expected: ['skill-creator'] },

  // slack
  { query: 'send a message to a Slack channel', expected: ['slack'] },
  { query: 'list Slack channels via CLI', expected: ['slack'] },

  // songsee
  { query: 'generate a spectrogram from an audio file', expected: ['songsee'] },
  { query: 'visualize audio features with songsee', expected: ['songsee'] },

  // sonoscli
  { query: 'play music on Sonos speakers', expected: ['sonoscli'] },
  { query: 'group Sonos speakers and set volume', expected: ['sonoscli'] },

  // spotify-player
  { query: 'search and play a Spotify track in terminal', expected: ['spotify-player'] },
  { query: 'control Spotify playback from command line', expected: ['spotify-player'] },

  // summarize
  { query: 'summarize a podcast URL', expected: ['summarize'] },
  { query: 'extract text transcript from a web article', expected: ['summarize'] },

  // test-before-ship
  { query: 'verify a feature is working before marking it done', expected: ['test-before-ship'] },
  { query: 'run tests before shipping code', expected: ['test-before-ship'] },

  // things-mac
  { query: 'add a task to Things 3 on mac', expected: ['things-mac'] },
  { query: 'list my to-do items in Things via CLI', expected: ['things-mac'] },

  // tmux
  { query: 'send keystrokes to a tmux session', expected: ['tmux'] },
  { query: 'remote control a tmux pane for an interactive CLI', expected: ['tmux'] },

  // trello
  { query: 'create a Trello card in a list', expected: ['trello'] },
  { query: 'move a Trello card to another board', expected: ['trello'] },

  // video-frames
  { query: 'extract frames from a video file with ffmpeg', expected: ['video-frames'] },
  { query: 'cut a short clip from a video', expected: ['video-frames'] },

  // voice-call
  { query: 'start a voice call via OpenClaw', expected: ['voice-call'] },
  { query: 'initiate a voice call plugin session', expected: ['voice-call'] },

  // wacli
  { query: 'send a WhatsApp message to someone', expected: ['wacli'] },
  { query: 'search WhatsApp chat history', expected: ['wacli'] },

  // weather
  { query: 'check the weather forecast', expected: ['weather'] },
  { query: 'what is the temperature outside right now', expected: ['weather'] },
  { query: 'get a 7 day forecast for my city', expected: ['weather'] },

  // web-signup
  { query: 'sign up for a web service without bot detection', expected: ['web-signup'] },
  { query: 'complete email verification during web signup', expected: ['web-signup'] },

  // xurl
  { query: 'make an authenticated request to the X Twitter API', expected: ['xurl'] },
  { query: 'use xurl CLI to call Twitter REST endpoints', expected: ['xurl'] },
];

/**
 * Naive baseline: substring match on skill name + description.
 * No TF-IDF weighting.
 */
export function naiveMatch(query: string, skills: SkillEntry[]): SkillEntry | null {
  const q = query.toLowerCase();
  const words = q.split(/\s+/).filter(w => w.length > 2);

  let bestSkill: SkillEntry | null = null;
  let bestScore = 0;

  for (const skill of skills) {
    const haystack = `${skill.name} ${skill.description}`.toLowerCase();
    let score = 0;
    for (const word of words) {
      if (haystack.includes(word)) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      bestSkill = skill;
    }
  }

  return bestScore > 0 ? bestSkill : null;
}

/**
 * Naive top-3 baseline: returns top 3 skills by naive score.
 */
export function naiveTop3(query: string, skills: SkillEntry[]): SkillEntry[] {
  const q = query.toLowerCase();
  const words = q.split(/\s+/).filter(w => w.length > 2);

  const scored = skills.map(skill => {
    const haystack = `${skill.name} ${skill.description}`.toLowerCase();
    let score = 0;
    for (const word of words) {
      if (haystack.includes(word)) score++;
    }
    return { skill, score };
  });

  return scored
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(r => r.skill);
}

/**
 * Compute eval metrics for a set of results.
 */
export function computeMetrics(
  testCases: TestCase[],
  index: SkillIndex,
  mode: 'tfidf' | 'naive'
): EvalMetrics {
  let hits1 = 0;
  let hits3 = 0;
  let reciprocalRankSum = 0;

  for (const tc of testCases) {
    let top1: string | null = null;
    let top3: string[] = [];

    if (mode === 'tfidf') {
      const results = findSkills(tc.query, index, 3);
      if (results.length > 0) {
        top1 = results[0]!.skill.name;
        top3 = results.map(r => r.skill.name);
      }
    } else {
      const best = naiveMatch(tc.query, index.skills);
      const best3 = naiveTop3(tc.query, index.skills);
      top1 = best?.name ?? null;
      top3 = best3.map(s => s.name);
    }

    // Check Precision@1
    if (top1 && tc.expected.includes(top1)) {
      hits1++;
    }

    // Check Hit@3
    if (top3.some(name => tc.expected.includes(name))) {
      hits3++;
    }

    // Compute reciprocal rank
    let rr = 0;
    for (let rank = 0; rank < top3.length; rank++) {
      if (tc.expected.includes(top3[rank]!)) {
        rr = 1 / (rank + 1);
        break;
      }
    }
    reciprocalRankSum += rr;
  }

  const total = testCases.length;
  return {
    precisionAt1: hits1 / total,
    hitAt3: hits3 / total,
    mrr: reciprocalRankSum / total,
    total,
    hits1,
    hits3,
    reciprocalRankSum,
  };
}

/**
 * Format a percentage for display.
 */
function pct(n: number): string {
  return (n * 100).toFixed(1) + '%';
}

/**
 * Run the full benchmark eval and print results.
 */
export async function runEval(): Promise<{ tfidf: EvalMetrics; naive: EvalMetrics }> {
  const config = await loadConfig();
  const index = await loadIndex(config.indexPath);

  if (!index) {
    console.error('No index found. Run `skillrouter index` first.');
    process.exit(1);
  }

  console.log(`\nSkillRouter Benchmark Eval`);
  console.log(`══════════════════════════════════════════`);
  console.log(`Index: ${index.skillCount} skills | Test cases: ${TEST_CASES.length}\n`);

  const tfidfMetrics = computeMetrics(TEST_CASES, index, 'tfidf');
  const naiveMetrics = computeMetrics(TEST_CASES, index, 'naive');

  // Print routing accuracy table
  console.log(`Routing Accuracy`);
  console.log(`─────────────────────────────────────────────────────────────`);
  console.log(`Metric          SkillRouter (TF-IDF)    Naive Baseline`);
  console.log(`─────────────────────────────────────────────────────────────`);
  console.log(`Precision@1     ${pct(tfidfMetrics.precisionAt1).padEnd(23)} ${pct(naiveMetrics.precisionAt1)}`);
  console.log(`Hit@3           ${pct(tfidfMetrics.hitAt3).padEnd(23)} ${pct(naiveMetrics.hitAt3)}`);
  console.log(`MRR             ${tfidfMetrics.mrr.toFixed(3).padEnd(23)} ${naiveMetrics.mrr.toFixed(3)}`);
  console.log(`─────────────────────────────────────────────────────────────`);
  console.log(`(${tfidfMetrics.total} total queries, top-3 search window)\n`);

  // Print per-query breakdown for failures
  console.log(`\nFailed Precision@1 cases (TF-IDF):`);
  console.log(`─────────────────────────────────────────────────────────────`);
  let failCount = 0;
  for (const tc of TEST_CASES) {
    const results = findSkills(tc.query, index, 3);
    const top1 = results[0]?.skill.name ?? '(no match)';
    if (!tc.expected.includes(top1)) {
      const top3Names = results.map(r => r.skill.name).join(', ') || '(no results)';
      console.log(`  ✗ "${tc.query}"`);
      console.log(`    expected: ${tc.expected.join(' or ')}  |  got: ${top3Names}`);
      failCount++;
    }
  }
  if (failCount === 0) {
    console.log('  None! Perfect Precision@1.');
  }
  console.log();

  return { tfidf: tfidfMetrics, naive: naiveMetrics };
}
