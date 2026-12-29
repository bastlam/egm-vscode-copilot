'use strict';
// The companion's only link, described in two places that must agree (roadmap/pwa-compagnon-cles.md,
// section 4): a secret under one fixed name in VS Code's secret storage, shared by all the windows of
// this computer, local or remote; and link.json, which gives the rights, where the extension runs.
// Neither VS Code nor network here: `secrets` is its storage, `folder` where the extension may write.

const { createHmac, randomBytes, timingSafeEqual } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

/** One name for all links: a new link replaces the previous one, whatever the window. */
const SECRET = 'egmOffice.companion.link';
const UNUSED_MS = 30 * 24 * 60 * 60 * 1000;

const macOf = (key, body) => createHmac('sha256', Buffer.from(key, 'base64url')).update(body, 'utf8').digest();

/** Windows refuses while another window reads the target: that lasts a moment. */
async function rename(from, to) {
  for (let tried = 0; ; tried += 1) {
    try { await fs.rename(from, to); return; } catch (error) {
      if (tried === 40 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
      await new Promise((next) => setTimeout(next, 25));
    }
  }
}

/** `now`: the time, for the tests. */
function createLinkStore({ secrets, folder, now = Date.now }) {
  const file = path.join(folder, 'link.json');
  const lastFile = path.join(folder, 'last-session.json'); // gives no right: a date

  /** Whole or not at all: another file, then its name. */
  async function write(target, text) {
    await fs.mkdir(folder, { recursive: true });
    const draft = `${target}.${randomBytes(6).toString('hex')}.tmp`;
    try {
      await fs.writeFile(draft, text, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
      await rename(draft, target);
    } catch (error) {
      await fs.rm(draft, { force: true }).catch(() => {});
      throw error;
    }
  }

  /**
   * The secret { linkId, project (its name), serverUrl, keys, tokens, fileKey }, or undefined without a
   * link. One that cannot be understood is `{ damaged: true }`: no link works, but there is one to remove.
   */
  async function secret() {
    const text = await secrets.get(SECRET);
    if (text === undefined) return undefined;
    try {
      const value = JSON.parse(text);
      const texts = [value.linkId, value.project, value.serverUrl, value.fileKey, value.keys.privateKey, value.keys.publicKey, value.tokens.computer, value.tokens.phone];
      return value.v === 1 && texts.every((one) => typeof one === 'string' && one) ? value : { damaged: true };
    } catch { return { damaged: true }; }
  }

  /** link.json as this secret vouches for it, or undefined: absent, changed, or another link's. */
  async function described({ linkId, serverUrl, fileKey }) {
    try {
      const { body, mac } = JSON.parse(await fs.readFile(file, 'utf8'));
      const [given, wanted] = [Buffer.from(mac, 'base64url'), macOf(fileKey, body)];
      if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return undefined;
      const value = JSON.parse(body); // only now
      return value.v === 1 && value.linkId === linkId && value.serverUrl === serverUrl ? value : undefined;
    } catch { return undefined; }
  }

  /** The link of this window's host, both places agreeing: { linkId, serverUrl, project, phone, rights, created, keys, tokens }. */
  async function read() {
    const found = await secret();
    if (!found || found.damaged) return undefined;
    const link = await described(found);
    return link && { ...link, keys: found.keys, tokens: found.tokens };
  }

  return {
    SECRET,
    secret,
    read,

    /** Before each command and each sending: does this link still exist? An error counts as no. */
    async holds(linkId) {
      try { return (await read())?.linkId === linkId; } catch { return false; }
    },

    /**
     * Creates the link, and so ends the previous one. `project`: { uri, name }; `phone`: { key, name };
     * `keys` and `tokens`: as text. Stopped halfway, no link works.
     */
    async create({ linkId, serverUrl, project, phone, rights, keys, tokens }) {
      const fileKey = randomBytes(32).toString('base64url');
      const body = JSON.stringify({ v: 1, linkId, serverUrl, project, phone, rights, created: now() });
      await secrets.store(SECRET, JSON.stringify({ v: 1, linkId, serverUrl, project: project.name, keys, tokens, fileKey }));
      await write(file, JSON.stringify({ body, mac: macOf(fileKey, body).toString('base64url') }));
    },

    /** Ends the link: the secret first, which is enough, then the file. Throws when the secret stays. */
    async destroy() {
      await secrets.delete(SECRET);
      if (await secrets.get(SECRET) !== undefined) throw new Error('the secret is still there');
      await Promise.allSettled([file, lastFile].map((one) => fs.rm(one, { force: true })));
    },

    /** A session opened: the link is used. */
    async used(linkId) { await write(lastFile, JSON.stringify({ linkId, at: now() })); },

    /** Whether `link` (read) had no session for thirty days. A date to come counts as today. */
    async unused(link) {
      let last = link.created;
      try {
        const { linkId, at } = JSON.parse(await fs.readFile(lastFile, 'utf8'));
        if (linkId === link.linkId && Number.isFinite(at)) last = Math.max(last, at);
      } catch { /* never used */ }
      return now() - last > UNUSED_MS;
    },
  };
}

module.exports = { createLinkStore, SECRET };
