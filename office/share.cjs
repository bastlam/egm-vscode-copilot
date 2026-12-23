// « Share EGM actions in Git »: whether .egm-office/ (the actions: questions, answers, reports) is
// kept out of the project's git, the default, or left to be committed. The choice is in the files
// themselves, so it goes with the repository. Nothing here commits, or removes from git.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

/** First line of .egm-office/.gitignore when shared: the installer reads it too (egm_copilot/__main__.py). */
const SHARED = '# egm-office: shared';
/** What stays on one machine: what a person allowed there, its launch files, and files of the moment. */
const SHARED_RULES = [
  SHARED,
  '# The actions of EGM Office are shared in git (its settings, « Share EGM actions in Git »), except:',
  '/runs/*/approvals/', '/runs/*/approval-mcp.json', '/runs/*/.before-resume/', '/runs/*/.before-resume.tmp/', '*.tmp', '*.zip',
].join('\n');
const PRIVATE_RULES = '# EGM Office work files (requests, Goldfish reports, journals): kept out of git.\n*';
/** The installer's block in the project's .gitignore, and its line for this folder. */
const BLOCK_START = '# >>> EGM (egm-copilot)';
const BLOCK_END = '# <<< EGM (egm-copilot)';
const FOLDER_LINE = '/.egm-office/';

// Read and written byte for byte (latin1): a .gitignore in another encoding keeps its accents.
const read = (file) => { try { return fs.readFileSync(file, 'latin1'); } catch { return ''; } };

/** The lines of the project's .gitignore, and where the installer's block starts and ends (-1: none). */
function block(folder) {
  const text = read(path.join(folder, '.gitignore'));
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line.startsWith(BLOCK_START));
  const end = start < 0 ? -1 : lines.findIndex((line, i) => i > start && line.startsWith(BLOCK_END));
  return { lines, start: end < 0 ? -1 : start, end, eol: text.includes('\r\n') ? '\r\n' : '\n' };
}

/** True or false; undefined when the project is not in a git working tree (nothing to choose). */
function sharedState(folder) {
  if (!folder) return undefined;
  for (let dir = path.resolve(folder); !fs.existsSync(path.join(dir, '.git')); dir = path.dirname(dir)) {
    if (path.dirname(dir) === dir) return undefined;
  }
  const { lines, start, end } = block(folder);
  return read(path.join(folder, '.egm-office', '.gitignore')).startsWith(SHARED) && !(start >= 0 && lines.slice(start, end).includes(FOLDER_LINE));
}

/** Writes the choice: .egm-office/.gitignore, and the folder's line in the installer's block if there is one. */
function setShared(folder, shared) {
  const own = path.join(folder, '.egm-office', '.gitignore');
  fs.mkdirSync(path.dirname(own), { recursive: true });
  fs.writeFileSync(own, `${shared ? SHARED_RULES : PRIVATE_RULES}\n`);
  const { lines, start, end, eol } = block(folder);
  if (start < 0) return;
  const inside = lines.slice(start + 1, end).filter((line) => line !== FOLDER_LINE);
  lines.splice(start + 1, end - start - 1, ...(shared ? [] : [FOLDER_LINE]), ...inside);
  const file = path.join(folder, '.gitignore');
  const after = lines.join(eol);
  if (after !== read(file)) fs.writeFileSync(file, after, 'latin1');
}

/** What git answers in the project (its output), or undefined when it fails or is not there. */
function git(folder, args) {
  return new Promise((resolve) => {
    execFile('git', args, { cwd: folder, timeout: 10_000, windowsHide: true }, (error, stdout) => resolve(error ? undefined : String(stdout)));
  });
}

/** Another rule of git that still leaves the actions out (« file:line:rule »), or undefined. */
async function stillIgnored(folder) {
  const out = await git(folder, ['check-ignore', '-v', '--no-index', '.egm-office/runs/x/run.json']);
  return out?.split('\t')[0].trim() || undefined;
}

/** True when git already follows files of the folder: the ignore rules no longer matter to them. */
async function alreadyTracked(folder) {
  return !!(await git(folder, ['ls-files', '--', '.egm-office']))?.trim();
}

module.exports = { SHARED, sharedState, setShared, stillIgnored, alreadyTracked };
