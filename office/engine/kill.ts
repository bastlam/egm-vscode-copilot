// Stopping an engine CLI with what it started: MCP servers (EGM Office's approval server), the
// shell commands of the Elephant, helpers. `child.kill()` only ends the CLI itself; what it
// started could outlive the run and keep its pipes open (no 'close', so no end of turn).
import { execFile, type ChildProcess, type SpawnOptions } from 'node:child_process';

/** How long a process group has after SIGTERM before SIGKILL (Linux, macOS). */
export const KILL_GRACE_MS = 2000;

/**
 * Spawn options for an engine CLI: on Linux and macOS the CLI leads a process group of its own,
 * so `killTree` reaches everything it started. Windows keeps the default (`detached` would open
 * a console of its own); `taskkill /T` follows the process tree there.
 */
export function groupOptions(platform: NodeJS.Platform = process.platform): Pick<SpawnOptions, 'detached'> {
  return platform === 'win32' ? {} : { detached: true };
}

/**
 * Ends `child` and every process it started. Windows: `taskkill /T /F` on its tree (the CLI
 * itself was already ended this hard by `child.kill()`). Linux, macOS: SIGTERM to its process
 * group, SIGKILL to what is left of it after KILL_GRACE_MS. Falls back to `child.kill()`.
 */
export function killTree(child: ChildProcess, platform: NodeJS.Platform = process.platform): void {
  const pid = child.pid;
  if (pid === undefined) return;
  if (platform === 'win32') {
    if (child.exitCode !== null || child.signalCode !== null) return;
    execFile('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true }, (error) => {
      if (error) try { child.kill(); } catch { /* gone */ }
    });
    return;
  }
  // The group may outlive its leader: sent even when the CLI itself has ended.
  if (!signalGroup(pid, 'SIGTERM')) {
    try { child.kill(); } catch { /* gone */ }
    return;
  }
  // SIGKILL only to a group still there: polled, so that once it is gone its number, free again,
  // is never signalled (a resumed run's new CLI could have been given it).
  const until = Date.now() + KILL_GRACE_MS;
  const poll = setInterval(() => {
    if (!signalGroup(pid, 0)) clearInterval(poll);
    else if (Date.now() >= until) {
      clearInterval(poll);
      signalGroup(pid, 'SIGKILL');
    }
  }, 100);
  poll.unref();
}

function signalGroup(pid: number, signal: NodeJS.Signals | 0): boolean {
  try {
    process.kill(-pid, signal);
    return true;
  } catch {
    return false;
  }
}
