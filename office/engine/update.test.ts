// EGM Office updates: the latest release's VSIX when it is newer, checked against SHA256SUMS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';

const require = createRequire(import.meta.url);
const {
  compareVersions, releaseVsix, expectedSha256, findUpdate, findThemePack, findThemePackUpdate, downloadVerified, LATEST, THEME_PACK_LATEST,
} = require('../update.cjs');

const release = (vsixVersion: string) => ({
  html_url: 'https://github.com/o/r/releases/tag/v1',
  assets: [
    { name: 'egm-vscode-copilot-1.0.0.zip', browser_download_url: 'https://x/zip' },
    { name: `egm-office-${vsixVersion}.vsix`, browser_download_url: 'https://x/vsix' },
    { name: 'SHA256SUMS', browser_download_url: 'https://x/sums' },
  ],
});

function fakeFetch(routes: Record<string, unknown>) {
  return async (url: string) => {
    const body = routes[url];
    if (body === undefined) return { ok: false, status: 404 };
    return {
      ok: true,
      status: 200,
      json: async () => body,
      arrayBuffer: async () => {
        const bytes = Buffer.from(body as string);
        return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length);
      },
    };
  };
}

test('versions compare part by part', () => {
  assert.equal(compareVersions('0.10.0', '0.9.0'), 1);
  assert.equal(compareVersions('0.9.0', '0.9.0'), 0);
  assert.equal(compareVersions('0.9.0', '1.0.0'), -1);
  assert.equal(compareVersions('1.0.0-beta', '1.0.0'), 0);
});

test('only a newer VSIX of the latest release is an update', async () => {
  assert.equal(releaseVsix({ assets: [] }), undefined);
  assert.equal(releaseVsix({ assets: release('1.0.0').assets.slice(0, 2) }), undefined, 'no SHA256SUMS, no update');
  assert.deepEqual(releaseVsix(release('1.2.3')), {
    version: '1.2.3', name: 'egm-office-1.2.3.vsix', url: 'https://x/vsix', sumsUrl: 'https://x/sums',
    notes: 'https://github.com/o/r/releases/tag/v1',
  });
  assert.equal((await findUpdate('0.9.0', fakeFetch({ [LATEST]: release('0.10.0') })))?.version, '0.10.0');
  assert.equal(await findUpdate('0.10.0', fakeFetch({ [LATEST]: release('0.10.0') })), undefined);
  await assert.rejects(findUpdate('0.9.0', fakeFetch({})), /404/);
});

test('the theme pack: the VSIX of its latest release, with its checksums', async () => {
  const packRelease = {
    html_url: 'https://github.com/o/pack/releases/tag/v1.2.0',
    assets: [
      { name: 'egm-office-theme-pack-1.2.0.vsix', browser_download_url: 'https://x/pack' },
      { name: 'SHA256SUMS', browser_download_url: 'https://x/pack-sums' },
    ],
  };
  assert.deepEqual(await findThemePack(fakeFetch({ [THEME_PACK_LATEST]: packRelease })), {
    version: '1.2.0', name: 'egm-office-theme-pack-1.2.0.vsix', url: 'https://x/pack', sumsUrl: 'https://x/pack-sums',
    notes: 'https://github.com/o/pack/releases/tag/v1.2.0',
  });
  // EGM Office's own VSIX is not the pack, and a release without checksums is refused.
  await assert.rejects(findThemePack(fakeFetch({ [THEME_PACK_LATEST]: release('1.0.0') })), /SHA256SUMS/);
  await assert.rejects(findThemePack(fakeFetch({ [THEME_PACK_LATEST]: { assets: packRelease.assets.slice(0, 1) } })), /SHA256SUMS/);
  await assert.rejects(findThemePack(fakeFetch({})), /404/);
  // Nor is the pack an update of EGM Office.
  assert.equal(releaseVsix(packRelease), undefined);
  // An update of the pack: only a newer release.
  const routes = fakeFetch({ [THEME_PACK_LATEST]: packRelease });
  assert.equal((await findThemePackUpdate('1.1.0', routes))?.version, '1.2.0');
  assert.equal(await findThemePackUpdate('1.2.0', routes), undefined);
});

test('the VSIX is used only when its SHA-256 matches SHA256SUMS', async () => {
  const vsix = 'fake vsix bytes';
  const digest = createHash('sha256').update(vsix).digest('hex');
  const update = releaseVsix(release('1.0.0'));
  assert.equal(expectedSha256(`${'0'.repeat(64)}  other.zip\r\n${digest}  egm-office-1.0.0.vsix\n`, 'egm-office-1.0.0.vsix'), digest);
  const good = await downloadVerified(update, fakeFetch({ 'https://x/sums': `${digest}  egm-office-1.0.0.vsix\n`, 'https://x/vsix': vsix }));
  assert.equal(good.toString(), vsix);
  await assert.rejects(downloadVerified(update, fakeFetch({ 'https://x/sums': `${'f'.repeat(64)}  egm-office-1.0.0.vsix\n`, 'https://x/vsix': vsix })), /mismatch/);
  await assert.rejects(downloadVerified(update, fakeFetch({ 'https://x/sums': '', 'https://x/vsix': vsix })), /not listed/);
});
