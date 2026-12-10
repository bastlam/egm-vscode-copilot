'use strict';
// Notifications of EGM Office: a question of the Elephant (or a command waiting for approval) and
// the end of an action, as a desktop notification and/or through an Apprise API server
// (https://github.com/caronc/apprise-api). Settings: egmOffice.notifications.*.

const { spawn } = require('node:child_process');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

/** The extension's icon, shown in the notification where the system allows it. */
const ICON = path.join(__dirname, 'media', 'icon.png');

/** At most this many characters of a question in a notification. */
const BODY_MAX = 240;

function clip(text, max = BODY_MAX) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/**
 * The notification for an engine event, or null when it needs none.
 * `context`: { label, project, t, statusWord }. `kind`: 'question' or 'end' (Apprise's type).
 */
function messageFor(event, { label, project, t, statusWord }) {
  const where = project ? `${project} · ${label}` : label;
  switch (event?.type) {
    case 'gate':
      return { kind: 'question', title: t('notify.question'), body: clip(`${event.gate?.question ?? ''}`) || where, where };
    case 'question':
      return { kind: 'question', title: t('notify.question'), body: clip(event.question || event.message) || where, where };
    case 'approval': {
      if (event.auto) return null;
      const command = typeof event.input?.command === 'string' ? event.input.command : event.tool;
      return { kind: 'question', title: t('notify.approval'), body: clip(command) || where, where };
    }
    case 'run.end':
      return {
        kind: 'end', status: event.status,
        title: t('notify.ended', { label, status: statusWord(event.status, t) }),
        body: project || label, where,
      };
    default:
      return null;
  }
}

/** Runs `command args`, resolves on exit 0, rejects otherwise (with its error output). */
function run(command, args, env) {
  return new Promise((resolve, reject) => {
    let err = '';
    const child = spawn(command, args, { env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    child.stderr.on('data', (chunk) => { err += chunk; });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(clip(err, 300) || `${command}: exit ${code}`))));
  });
}

// Windows toast through the WinRT API of Windows PowerShell, under PowerShell's own app id (no
// registration needed). Title and text come through the environment, escaped for XML in the
// script: nothing from the question is ever parsed as PowerShell.
const WINDOWS_TOAST = [
  '$ErrorActionPreference = "Stop"',
  '[void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]',
  '[void][Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]',
  '$title = [Security.SecurityElement]::Escape($env:EGM_NOTIFY_TITLE)',
  '$body = [Security.SecurityElement]::Escape($env:EGM_NOTIFY_BODY)',
  '$icon = [Security.SecurityElement]::Escape($env:EGM_NOTIFY_ICON)',
  '$xml = New-Object Windows.Data.Xml.Dom.XmlDocument',
  '$xml.LoadXml("<toast><visual><binding template=""ToastGeneric""><image placement=""appLogoOverride"" src=""$icon""/><text>$title</text><text>$body</text><text placement=""attribution"">EGM Office</text></binding></visual></toast>")',
  '$app = "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe"',
  '[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show([Windows.UI.Notifications.ToastNotification]::new($xml))',
].join('; ');

/**
 * A desktop notification: a Windows toast, macOS Notification Center, or notify-send on Linux,
 * with the extension's icon (not on macOS, where a script's notification has the icon of Script Editor).
 */
function desktop(title, body, platform = process.platform, icon = ICON) {
  if (platform === 'win32') {
    return run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', WINDOWS_TOAST], { EGM_NOTIFY_TITLE: title, EGM_NOTIFY_BODY: body, EGM_NOTIFY_ICON: pathToFileURL(icon).href });
  }
  if (platform === 'darwin') {
    return run('osascript', ['-e', 'on run argv', '-e', 'display notification (item 2 of argv) with title (item 1 of argv) subtitle "EGM Office"', '-e', 'end run', title, body]);
  }
  // Linux: notify-send (libnotify), else the freedesktop notification service through gdbus.
  return run('notify-send', ['--app-name=EGM Office', `--icon=${icon}`, title, body]).catch((error) => {
    if (error?.code !== 'ENOENT') throw error;
    return run('gdbus', ['call', '--session', '--dest', 'org.freedesktop.Notifications', '--object-path', '/org/freedesktop/Notifications',
      '--method', 'org.freedesktop.Notifications.Notify', 'EGM Office', '0', icon, title, body, '[]', '{}', '10000']);
  });
}

/**
 * The Apprise API request for a message: POST {server}/notify/{key} (a configuration saved on
 * the server) or POST {server}/notify/ with the channel URLs. Null when not configured.
 */
function appriseRequest(settings, message) {
  const server = String(settings.server ?? '').trim().replace(/\/+$/, '');
  const key = String(settings.key ?? '').trim();
  const urls = String(settings.urls ?? '').trim();
  if (!server || (!key && !urls)) return null;
  const type = message.kind === 'end' ? (message.status === 'done' ? 'success' : 'warning') : 'info';
  const payload = { title: message.title, body: message.body, type, format: 'text' };
  const tag = String(settings.tag ?? '').trim();
  if (key) { if (tag) payload.tag = tag; } else payload.urls = urls;
  return { url: key ? `${server}/notify/${encodeURIComponent(key)}` : `${server}/notify/`, payload };
}

async function apprise(settings, message, fetchImpl = globalThis.fetch) {
  const request = appriseRequest(settings, message);
  if (!request) throw new Error('Apprise: server and configuration key (or URLs) are required');
  const response = await fetchImpl(request.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request.payload),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Apprise: HTTP ${response.status}${text ? ` ${clip(text, 200)}` : ''}`);
  }
}

/**
 * Sends `message` on the channels the settings turn on. `settings`: { system, onlyWhenUnfocused,
 * apprise: { enabled, server, key, urls, tag } }; `focused`: VS Code has the focus. Resolves to
 * the errors met ([{ channel, error }]), never rejects. `force`: ignores onlyWhenUnfocused (test).
 */
async function send(message, settings, { focused = false, force = false, sendDesktop = desktop, sendApprise = apprise } = {}) {
  if (!message) return [];
  if (!force && settings.onlyWhenUnfocused && focused) return [];
  const jobs = [];
  if (settings.system) jobs.push(['system', () => sendDesktop(message.title, message.body)]);
  if (settings.apprise?.enabled) jobs.push(['apprise', () => sendApprise(settings.apprise, message)]);
  const results = await Promise.allSettled(jobs.map(([, job]) => job()));
  return results.flatMap((r, i) => (r.status === 'rejected' ? [{ channel: jobs[i][0], error: String(r.reason?.message ?? r.reason) }] : []));
}

module.exports = { messageFor, send, desktop, apprise, appriseRequest, clip };
