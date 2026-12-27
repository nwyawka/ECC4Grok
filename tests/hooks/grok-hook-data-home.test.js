/**
 * Grok plugin hooks must persist ECC state under the Grok data home,
 * not Claude's ~/.claude folders.
 *
 * Run with: node tests/hooks/grok-hook-data-home.test.js
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const repoRoot = path.resolve(__dirname, '..', '..');
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    return true;
  } catch (error) {
    console.log(`  ✗ ${name}`);
    console.log(`    Error: ${error.message}`);
    return false;
  }
}

function makeHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ecc-grok-hook-home-'));
}

function grokEnv(home, extra = {}) {
  return {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    GROK_HOME: path.join(home, '.grok'),
    GROK_PLUGIN_ROOT: path.join(repoRoot),
    GROK_PLUGIN_DATA: path.join(home, '.grok', 'plugin-data', 'ecc'),
    ECC_AGENT_DATA_HOME: undefined,
    CLAUDE_CONFIG_DIR: undefined,
    CURSOR_VERSION: undefined,
    CURSOR_PROJECT_DIR: undefined,
    ECC_PLAN_CANVAS_STATE_DIR: undefined,
    ...extra,
  };
}

function grokDataHome(home) {
  return path.join(home, '.grok', 'ecc');
}

console.log('\n=== Testing Grok hook data home ===\n');

if (test('SessionStart creates learned skills under ~/.grok/ecc and ignores a broken ~/.claude/skills symlink', () => {
  const home = makeHome();
  const project = path.join(home, 'project');
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true });
  fs.symlinkSync(path.join(home, 'missing-claude-skills'), path.join(home, '.claude', 'skills'));

  try {
    const result = spawnSync(process.execPath, [path.join(repoRoot, 'scripts/hooks/session-start.js')], {
      cwd: project,
      encoding: 'utf8',
      timeout: 15000,
      input: JSON.stringify({
        hook_event_name: 'SessionStart',
        source: 'startup',
        session_id: 'grok-session-start',
        cwd: project,
      }),
      env: grokEnv(home, {
        ECC_SESSION_START_CONTEXT: 'false',
        ECC_SESSION_RETENTION_DAYS: '30',
      }),
    });

    assert.strictEqual(result.status, 0, result.stdout + result.stderr);
    assert.ok(
      fs.existsSync(path.join(grokDataHome(home), 'skills', 'learned')),
      'expected learned skills under the Grok data home'
    );
    assert.ok(
      fs.existsSync(path.join(grokDataHome(home), 'session-data')),
      'expected session data under the Grok data home'
    );
    assert.ok(
      !fs.existsSync(path.join(home, '.claude', 'skills', 'learned')),
      'SessionStart must not create Claude learned-skill folders'
    );
    assert.ok(
      !String(result.stderr).includes("Failed to create directory"),
      result.stderr
    );
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
})) passed++; else failed++;

if (test('evaluate-session stores learned skills under ~/.grok/ecc even when config still names the Claude path', () => {
  const home = makeHome();
  try {
    const result = spawnSync(process.execPath, [path.join(repoRoot, 'scripts/hooks/evaluate-session.js')], {
      encoding: 'utf8',
      timeout: 15000,
      input: JSON.stringify({ session_id: 'grok-eval' }),
      env: grokEnv(home),
    });

    assert.strictEqual(result.status, 0, result.stdout + result.stderr);
    assert.ok(
      fs.existsSync(path.join(grokDataHome(home), 'skills', 'learned')),
      'expected evaluate-session to create the Grok learned-skills directory'
    );
    assert.ok(
      !fs.existsSync(path.join(home, '.claude', 'skills', 'learned')),
      'evaluate-session must not create the Claude learned-skills directory'
    );
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
})) passed++; else failed++;

if (test('post-bash audit log writes under ~/.grok/ecc', () => {
  const home = makeHome();
  try {
    const result = spawnSync(process.execPath, [
      path.join(repoRoot, 'scripts/hooks/post-bash-command-log.js'),
      'audit',
    ], {
      encoding: 'utf8',
      timeout: 15000,
      input: JSON.stringify({ tool_input: { command: 'echo grok-hook-log' } }),
      env: grokEnv(home),
    });

    assert.strictEqual(result.status, 0, result.stdout + result.stderr);
    const logPath = path.join(grokDataHome(home), 'bash-commands.log');
    assert.ok(fs.existsSync(logPath), 'expected bash log under the Grok data home');
    assert.ok(fs.readFileSync(logPath, 'utf8').includes('echo grok-hook-log'));
    assert.ok(
      !fs.existsSync(path.join(home, '.claude', 'bash-commands.log')),
      'post-bash must not write the Claude command log'
    );
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
})) passed++; else failed++;

if (test('plan-canvas SessionStart reads open sessions from ~/.grok/ecc/plan-canvas', () => {
  const home = makeHome();
  const stateDir = path.join(grokDataHome(home), 'plan-canvas');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'sessions.json'), JSON.stringify({
    sessions: {
      abcdef123456: {
        key: 'abcdef123456',
        file: path.join(home, 'plan.md'),
        status: 'open',
      },
    },
  }));

  try {
    const result = spawnSync(process.execPath, [path.join(repoRoot, 'scripts/hooks/plan-canvas-sessions.js')], {
      encoding: 'utf8',
      timeout: 15000,
      input: '{}',
      env: grokEnv(home),
    });

    assert.strictEqual(result.status, 0, result.stdout + result.stderr);
    assert.ok(
      String(result.stdout).includes('[PlanCanvas]') && String(result.stdout).includes('plan.md'),
      `expected the Grok plan-canvas session to surface, got: ${result.stdout}\n${result.stderr}`
    );
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
})) passed++; else failed++;

if (test('plan-canvas state dir resolves to ~/.grok/ecc/plan-canvas in Grok plugin hooks', () => {
  const home = makeHome();
  const previous = {
    HOME: process.env.HOME,
    USERPROFILE: process.env.USERPROFILE,
    GROK_HOME: process.env.GROK_HOME,
    GROK_PLUGIN_ROOT: process.env.GROK_PLUGIN_ROOT,
    ECC_AGENT_DATA_HOME: process.env.ECC_AGENT_DATA_HOME,
    CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR,
    ECC_PLAN_CANVAS_STATE_DIR: process.env.ECC_PLAN_CANVAS_STATE_DIR,
  };

  try {
    process.env.HOME = home;
    process.env.USERPROFILE = home;
    process.env.GROK_HOME = path.join(home, '.grok');
    process.env.GROK_PLUGIN_ROOT = repoRoot;
    delete process.env.ECC_AGENT_DATA_HOME;
    delete process.env.CLAUDE_CONFIG_DIR;
    delete process.env.ECC_PLAN_CANVAS_STATE_DIR;
    delete require.cache[require.resolve('../../scripts/lib/plan-canvas/sessions')];
    const { resolveStateDir } = require('../../scripts/lib/plan-canvas/sessions');
    assert.strictEqual(resolveStateDir(), path.join(home, '.grok', 'ecc', 'plan-canvas'));
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    delete require.cache[require.resolve('../../scripts/lib/plan-canvas/sessions')];
    fs.rmSync(home, { recursive: true, force: true });
  }
})) passed++; else failed++;

console.log(`\n=== Test Results ===\nPassed: ${passed}\nFailed: ${failed}\n`);
if (failed > 0) process.exit(1);
