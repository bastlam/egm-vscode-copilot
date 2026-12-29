import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { createJournal } = createRequire(import.meta.url)('../journal.cjs');

type Message = Record<string, any>;

test('every subscriber gets each message, until it leaves', () => {
  const journal = createJournal();
  const one: Message[] = [];
  const two: Message[] = [];
  journal.subscribe((message: Message) => one.push(message));
  const leave = journal.subscribe((message: Message) => two.push(message));
  journal.publish({ type: 'reset' });
  leave();
  journal.publish({ type: 'report' });
  assert.deepEqual(one.map((m) => m.type), ['reset', 'report']);
  assert.deepEqual(two.map((m) => m.type), ['reset']);
});

test('without any subscriber the journal is kept all the same, passing messages left out', () => {
  const journal = createJournal();
  journal.publish({ type: 'event', event: { type: 'stage' } });
  journal.publish({ type: 'event', event: { type: 'stage', ts: 5 } });
  journal.publish({ type: 'report' });
  assert.equal(journal.messages.length, 2);
  assert.equal(typeof journal.messages[0].event.ts, 'number');
  assert.equal(journal.messages[1].event.ts, 5, 'a time already there stays');
});

test('activity: one batch per moment, the last 5000 kept, emptied by a new action', async () => {
  const journal = createJournal();
  let batch: (message: Message) => void;
  const sent = new Promise<Message>((resolve) => { batch = resolve; });
  journal.subscribe((message: Message) => batch(message));
  for (let n = 0; n < 5001; n += 1) journal.publishActivity({ n });
  assert.equal(journal.activity.length, 5000);
  assert.equal(journal.activity[0].n, 1);
  const message = await sent;
  assert.equal(message.type, 'activity');
  assert.equal(message.items.length, 5001);
  journal.publish({ type: 'reset' });
  assert.deepEqual(journal.activity, []);
});

test('a document read is remembered in an action only, and nothing is sent', () => {
  const journal = createJournal();
  journal.subscribe(() => assert.fail('sent'));
  journal.markSeen('a.md');
  assert.deepEqual(journal.messages, []);
  journal.load([{ type: 'reset' }]);
  journal.markSeen('a.md');
  assert.deepEqual(journal.messages, [{ type: 'reset' }, { type: 'seen', path: 'a.md' }]);
});
