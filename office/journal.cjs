'use strict';
// The journal of the action shown: what the panel was told since it started, and what the agents do.
// The only owner of both. Its subscribers (the panel) get each message as it comes; one that arrives
// late, or comes back, reads `messages` and `activity`. No VS Code here. Not to be confused with
// transcript.cjs, which writes the journal of a run as Markdown from its files.

/** The messages kept for a panel opened later: the others only matter at the moment they are sent. */
const KEPT = new Set(['reset', 'history', 'event', 'answered', 'help.previous', 'next', 'flow']);

/** At most this many activity items, sent in batches every BATCH_MS. */
const ACTIVITY_KEPT = 5000;
const BATCH_MS = 200;

function createJournal() {
  /**
   * What the panel was told since the last action started: replayed when the panel is closed and
   * opened again, so a running (or finished) action is shown as it stands.
   */
  let messages = [];
  /**
   * What the Elephant and the Goldfish do as they work (thoughts, tools, messages): kept in memory
   * for a reopened panel, never written to disk, gone when VS Code closes. Sent in small batches.
   */
  let activity = [];
  let queue = [];
  let timer;
  const subscribers = new Set();
  const deliver = (message) => { for (const subscriber of subscribers) subscriber(message); };

  return {
    /** To read only: changed through the functions below. */
    get messages() { return messages; },
    get activity() { return activity; },

    /** `subscriber(message)` for each message to come. Returns the function that ends it. */
    subscribe(subscriber) {
      subscribers.add(subscriber);
      return () => { subscribers.delete(subscriber); };
    },

    /** Sends a message, kept or not; `reset` (a new action) empties the journal first. */
    publish(message) {
      if (message.type === 'reset') {
        messages = [];
        activity = [];
        queue = [];
      }
      if (KEPT.has(message.type)) {
        messages.push(message.type === 'event' && message.event.ts === undefined
          ? { ...message, event: { ts: Date.now(), ...message.event } } : message);
      }
      deliver(message);
    },

    /** Something an agent did: sent with the others of the same moment (message `activity`). */
    publishActivity(item) {
      activity.push(item);
      if (activity.length > ACTIVITY_KEPT) activity = activity.slice(-ACTIVITY_KEPT);
      queue.push(item);
      timer ??= setTimeout(() => {
        timer = undefined;
        const items = queue;
        queue = [];
        deliver({ type: 'activity', items });
      }, BATCH_MS);
    },

    /** The messages of an earlier action, read from its files: nothing is sent. */
    load(earlier) { messages = earlier; },

    /** Another action is shown: the activity was not its own. */
    clearActivity() { activity = []; },

    /** A document read in the panel, remembered for a reopened one: nothing is sent. */
    markSeen(path) {
      if (messages.length) messages.push({ type: 'seen', path });
    },
  };
}

module.exports = { createJournal };
