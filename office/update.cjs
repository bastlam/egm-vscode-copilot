// EGM Office updates: the latest GitHub release's VSIX, when it is newer than the running
// extension, checked against the release's SHA256SUMS. The theme pack (a separate extension) is
// fetched the same way from its own releases. No dependency on VS Code, so it can be
// tested on its own (see engine/update.test.ts).
'use strict';
const crypto = require('node:crypto');

const LATEST = 'https://api.github.com/repos/bastlam/egm-vscode-copilot/releases/latest';
const VSIX = /^egm-office-(\d+\.\d+\.\d+)\.vsix$/;
const THEME_PACK_LATEST = 'https://api.github.com/repos/bastlam/egm-office-theme_pack/releases/latest';
const THEME_PACK_VSIX = /^egm-office-theme-pack-(\d+\.\d+\.\d+)\.vsix$/;

/** -1, 0 or 1, comparing two x.y.z versions (a pre-release suffix is ignored). */
function compareVersions(a, b) {
  const parts = (v) => String(v).split('-')[0].split('.').map((n) => Number.parseInt(n, 10) || 0);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0) ? -1 : 1;
  return 0;
}

/** The release's VSIX (EGM Office's, or another pattern's) and checksums, or undefined when it has none. */
function releaseVsix(release, pattern = VSIX) {
  const assets = Array.isArray(release?.assets) ? release.assets : [];
  const vsix = assets.find((a) => pattern.test(a?.name ?? ''));
  const sums = assets.find((a) => a?.name === 'SHA256SUMS');
  if (!vsix || !sums) return undefined;
  return {
    version: pattern.exec(vsix.name)[1],
    name: vsix.name,
    url: vsix.browser_download_url,
    sumsUrl: sums.browser_download_url,
    notes: release.html_url,
  };
}

/** The SHA-256 listed for a file in a SHA256SUMS text (« <hex>  <name> » lines). */
function expectedSha256(sums, name) {
  for (const line of String(sums).split(/\r?\n/)) {
    const match = /^([0-9a-f]{64})\s+\*?(.+)$/i.exec(line.trim());
    if (match && match[2] === name) return match[1].toLowerCase();
  }
  return undefined;
}

/** The latest release of a repository (GitHub's API URL), as JSON. */
async function latestRelease(url, fetchImpl) {
  const response = await fetchImpl(url, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'egm-office' } });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return response.json();
}

/** The newer VSIX of the latest release, or undefined when the running version is up to date. */
async function findUpdate(current, fetchImpl = fetch) {
  const found = releaseVsix(await latestRelease(LATEST, fetchImpl));
  return found && compareVersions(found.version, current) > 0 ? found : undefined;
}

/** The theme pack's VSIX in its latest release, with its checksums; throws when the release has none. */
async function findThemePack(fetchImpl = fetch) {
  const found = releaseVsix(await latestRelease(THEME_PACK_LATEST, fetchImpl), THEME_PACK_VSIX);
  if (!found) throw new Error('the latest release of the theme pack has no VSIX with its SHA256SUMS');
  return found;
}

/** The theme pack of its latest release when it is newer than the installed one, else undefined. */
async function findThemePackUpdate(installed, fetchImpl = fetch) {
  const found = await findThemePack(fetchImpl);
  return compareVersions(found.version, installed) > 0 ? found : undefined;
}

/** Downloads the VSIX and returns its bytes, once its SHA-256 matches the release's SHA256SUMS. */
async function downloadVerified(update, fetchImpl = fetch) {
  const get = async (url) => {
    const response = await fetchImpl(url, { headers: { 'User-Agent': 'egm-office' } });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  };
  const expected = expectedSha256((await get(update.sumsUrl)).toString('utf8'), update.name);
  if (!expected) throw new Error(`${update.name} is not listed in SHA256SUMS`);
  const bytes = await get(update.url);
  const actual = crypto.createHash('sha256').update(bytes).digest('hex');
  if (actual !== expected) throw new Error(`${update.name}: SHA-256 mismatch`);
  return bytes;
}

module.exports = {
  LATEST, THEME_PACK_LATEST, THEME_PACK_VSIX, compareVersions, releaseVsix, expectedSha256, findUpdate, findThemePack, findThemePackUpdate, downloadVerified,
};
