#!/usr/bin/env node
'use strict';

const path = require('path');
const { spawnSync } = require('child_process');

const SELECTION_FLAGS = new Set(['--profile', '--modules', '--with', '--skill', '--skills', '--config']);
const VALUE_FLAGS = new Set([
  ...SELECTION_FLAGS,
  '--without',
  '--locale',
  '--consent-mcp',
  '--source-sha',
]);
function canonicalArgs(argv = process.argv.slice(2)) {
  let args = [];
  let hasSelection = false;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--target') {
      const value = argv[index + 1];
      if (!value || value.startsWith('-')) {
        throw new Error('Missing value for --target');
      }
      if (value !== 'grok') {
        throw new Error(`Invalid value for --target: ${value}; expected grok`);
      }
      index += 1;
      continue;
    }
    args = [...args, argument];
    if (SELECTION_FLAGS.has(argument)) hasSelection = true;
    if (VALUE_FLAGS.has(argument)) {
      const value = argv[index + 1];
      if (!value || value.startsWith('-')) {
        throw new Error(`Missing value for ${argument}`);
      }
      args = [...args, value];
      index += 1;
    } else if (!argument.startsWith('-')) {
      hasSelection = true;
    }
  }
  if (!hasSelection && !args.includes('--help') && !args.includes('-h')) {
    args = ['--profile', 'full', ...args];
  }
  return ['--target', 'grok', ...args];
}

function enableInstalledPlugin() {
  const os = require('os');
  const fs = require('fs');
  const grokRoot = process.env.GROK_HOME
    || path.join(process.env.HOME || os.homedir(), '.grok');
  const configPath = path.join(grokRoot, 'config.toml');
  fs.mkdirSync(grokRoot, { recursive: true });
  let config = fs.existsSync(configPath) ? fs.readFileSync(configPath, 'utf8') : '';
  if (/^\s*enabled\s*=\s*\[[^\]]*["']ecc["']/m.test(config)) {
    return;
  }
  if (/^\[plugins\]\s*$/m.test(config)) {
    if (/^\[plugins\][\s\S]*?^enabled\s*=\s*\[/m.test(config)) {
      config = config.replace(
        /(^\[plugins\][\s\S]*?^enabled\s*=\s*\[)([^\]]*)(\])/m,
        (_, start, inner, end) => {
          const trimmed = inner.trim();
          const next = trimmed ? `${trimmed.replace(/,?\s*$/, '')}, "ecc"` : '"ecc"';
          return `${start}${next}${end}`;
        }
      );
    } else {
      config = config.replace(/^\[plugins\]\s*$/m, '[plugins]\nenabled = ["ecc"]');
    }
  } else {
    config = `${config.replace(/\s*$/, '')}\n\n[plugins]\nenabled = ["ecc"]\n`;
  }
  fs.writeFileSync(configPath, config.endsWith('\n') ? config : `${config}\n`);
}

function main() {
  const args = canonicalArgs();
  const dryRun = args.includes('--dry-run');
  const result = spawnSync(
    process.execPath,
    [path.join(__dirname, 'install-apply.js'), ...args],
    { stdio: 'inherit' }
  );
  if (result.error) throw result.error;
  process.exitCode = result.status === null ? 1 : result.status;
  if (process.exitCode === 0 && !dryRun && !args.includes('--help') && !args.includes('-h')) {
    enableInstalledPlugin();
  }
}

if (require.main === module) main();

module.exports = {
  canonicalArgs,
  main,
};
