'use strict';

const CLAUDE_MODEL_ALIASES = new Set(['opus', 'sonnet', 'haiku']);

function adaptGrokAgent(source, label = '<unknown>') {
  const raw = String(source || '');
  if (label !== '<unknown>' && !/\.md$/i.test(String(label))) {
    return raw;
  }
  const match = raw.match(/^---(\r?\n)([\s\S]*?)\r?\n---(\r?\n?)/);
  if (!match) {
    throw new Error(`Cannot adapt Grok agent ${label}: missing YAML frontmatter`);
  }

  const newline = match[1];
  const lines = match[2].split(/\r?\n/);
  const adapted = [];
  for (const line of lines) {
    const modelMatch = line.match(/^model:\s*(.+?)\s*$/);
    if (modelMatch && CLAUDE_MODEL_ALIASES.has(modelMatch[1].replace(/^['"]|['"]$/g, ''))) {
      continue;
    }
    adapted.push(line);
  }

  return `---${newline}${adapted.join(newline)}${newline}---${match[3] || newline}${raw.slice(match[0].length)}`;
}

module.exports = {
  CLAUDE_MODEL_ALIASES,
  adaptGrokAgent,
};
