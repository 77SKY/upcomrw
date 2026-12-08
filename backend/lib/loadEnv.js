const fs = require('fs');
const path = require('path');

const KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

function parse(content) {
  const result = {};
  for (const rawLine of String(content || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim().replace(/^export\s+/, '');
    if (!KEY_PATTERN.test(key)) continue;
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    } else {
      const comment = value.indexOf(' #');
      if (comment !== -1) value = value.slice(0, comment).trim();
    }
    result[key] = value;
  }
  return result;
}

function loadEnv(filePath) {
  const target = filePath || path.join(__dirname, '..', '.env');
  let content;
  try {
    content = fs.readFileSync(target, 'utf8');
  } catch {
    return {};
  }
  const parsed = parse(content);
  for (const [key, value] of Object.entries(parsed)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
  return parsed;
}

module.exports = loadEnv;
module.exports.parse = parse;
module.exports.loadEnv = loadEnv;
