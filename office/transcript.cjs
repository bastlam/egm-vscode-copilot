// The journal of an EGM Office action as a Markdown file: what the panel's journal shows, written
// from the run's files (run.json, events.jsonl, help/), so a finished or resumed action exports as
// well as a running one. Texts in the interface language (t: a translator of media/i18n.js).
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const LENSES = ['zoom_out', 'inventive_catalyst', 'comprehension', 'design_critic', 'structural', 'style', 'implementation_readiness', 'codebase_details'];

/** A link from the exported file to `file` (absolute, or relative to the project). */
function linkTo(file, { folder, target }) {
  const rel = path.relative(path.dirname(target), path.resolve(folder, file)).split(path.sep).join('/');
  return `[${path.basename(file)}](<${rel}>)`;
}

/** Text quoted as a Markdown block: the lead's Markdown keeps its form, set apart from the journal. */
function quote(text) {
  return String(text ?? '').trim().split(/\r?\n/).map((line) => (line ? `> ${line}` : '>')).join('\n');
}

/**
 * What the lead said in a turn, for the reader: without the turn-end markers (EGM-OFFICE: WAIT
 * or DONE) nor the validation block (its question and options are written with the gate).
 */
function leadText(output) {
  return String(output ?? '')
    .replace(/```egm-gate[\s\S]*?```/g, '')
    .split(/\r?\n/).filter((line) => !/^[\s>*_`]*EGM[-‐-―−]OFFICE\s*:\s*(WAIT|DONE)[\s*_`]*$/i.test(line)).join('\n')
    .trim();
}

/** An answer as the person gave it: « option 2: Yes » is the option's text. */
function answerText(answer) {
  return String(answer ?? '').replace(/^option \d+:\s*/i, '').trim();
}

const seconds = (ms) => (ms >= 60_000 ? `${Math.round(ms / 60_000)} min` : `${Math.max(1, Math.round((ms ?? 0) / 1000))} s`);

function addUsage(total, u) {
  const sum = { ...(total ?? { inputTokens: 0, outputTokens: 0, cachedTokens: 0 }) };
  for (const key of ['inputTokens', 'outputTokens', 'cachedTokens', 'premiumRequests', 'aiCredits', 'costUsd']) {
    if (typeof u?.[key] === 'number') sum[key] = (sum[key] ?? 0) + u[key];
  }
  return sum;
}

/** The help conversations of the run (help/NN.md), oldest first. */
function helpFiles(runDir) {
  try {
    return fs.readdirSync(path.join(runDir, 'help')).filter((name) => /\.md$/i.test(name)).sort()
      .map((name) => path.join(runDir, 'help', name));
  } catch {
    return [];
  }
}

/**
 * The Markdown journal of a run. `record`: its run.json; `events`: events.jsonl (readHistory);
 * `folder`: the project; `target`: where the file will be written (links are relative to it);
 * `label`, `engine`: the action's and the engine's names; `now`: the export's date.
 */
function transcriptMarkdown({ record, events, folder, target, t, label, engine, help = [], now = new Date() }) {
  const at = { folder, target };
  const clock = (ts) => new Date(ts).toLocaleTimeString(t.locale, { hour: '2-digit', minute: '2-digit' });
  const day = (ts) => new Date(ts).toLocaleString(t.locale, { dateStyle: 'long', timeStyle: 'short' });
  const models = (lead, goldfish) => (!goldfish || goldfish === lead ? t('models.one', { model: lead }) : t('models.both', { lead, goldfish }));
  const lens = (key, title) => (LENSES.includes(key) ? t(`lens.${key}`) : title || key);
  const out = [`# ${t('md.title', { action: label })}`, ''];

  const source = events.find((e) => e.type === 'source');
  const rows = [
    [t('md.project'), path.basename(folder)],
    [t('md.engine'), engine],
    [t('md.models'), models(record.model, record.goldfishModel ?? record.model)],
    [t('md.language'), record.language],
    [t('md.started'), record.created ? day(record.created) : ''],
    [t('md.args'), record.args ? record.args.replace(/\s*\r?\n\s*/g, ' ') : ''],
    [t('md.source'), source ? linkTo(source.path, at) : ''],
  ].filter(([, value]) => value);
  out.push(`| | |`, `| --- | --- |`, ...rows.map(([name, value]) => `| ${name} | ${String(value).replace(/\|/g, '\\|')} |`), '');

  out.push(`## ${t('md.journal')}`, '');
  const usage = { lead: undefined, goldfish: undefined };
  const titles = new Map();
  let said = ''; // the lead's last turn: a question it contains is not written twice
  let started = false;
  for (const event of events) {
    const time = event.ts ? `**${clock(event.ts)}** · ` : '';
    switch (event.type) {
      case 'run.start':
        if (started) out.push('---', '', `*${t('p.resumeSeparator')}*`, '');
        out.push(`${time}${event.resumed ? t('p.resumedAction') : t('p.launched', { models: models(event.model, event.goldfishModel) })}`, '');
        started = true;
        break;
      case 'lead.turn.end':
        out.push(`### ${event.ts ? `${clock(event.ts)} · ` : ''}${t('md.turn', { turn: event.turn, time: seconds(event.ms) })}`, '');
        said = leadText(event.output);
        if (said) out.push(quote(said), '');
        break;
      case 'gate':
        out.push(`${time}**${t('md.question')}**`, '', quote(event.gate?.question), '');
        said = '';
        if (event.gate?.options?.length) out.push(...event.gate.options.map((o, i) => `${i + 1}. ${o}`), '');
        break;
      case 'question':
        // Already in the turn just above: the answer follows it.
        if (!said.includes(String(event.question ?? '').trim())) out.push(`${time}**${t('md.question')}**`, '', quote(event.question), '');
        said = '';
        break;
      case 'answer':
        out.push(`${time}**${t('md.answer')}**`, '', quote(answerText(event.answer)), '');
        break;
      case 'stage':
        out.push(`#### ${t(`stage.${event.stage}`) === `stage.${event.stage}` ? event.label : t(`stage.${event.stage}`)}`, '');
        break;
      case 'goldfish.start':
        titles.set(event.id, event.title);
        break;
      case 'goldfish.end':
        if (event.status === 'completed') {
          const report = event.report ? ` — ${linkTo(event.report, at)}` : '';
          const s = event.summary;
          const counts = s ? [['sev.blocker', s.blocker], ['sev.major', s.major], ['sev.nit', s.nit]].filter(([, n]) => n).map(([key, n]) => t.n(key, n)) : [];
          out.push(`- ${time}${t('md.goldfishDone', { lens: lens(event.key, titles.get(event.id)), time: seconds(event.ms) })}${counts.length ? ` (${counts.join(', ')})` : ''}${report}`);
          const excerpt = String(s?.excerpt ?? '').replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
          if (excerpt) out.push(`  > ${excerpt}`);
          out.push('');
        } else {
          out.push(`- ${time}${t('p.failure', { lens: lens(event.key, titles.get(event.id)), attempt: event.attempt, cause: '', next: '' })}`, '');
        }
        break;
      case 'deliverable':
        out.push(`${time}${t('md.deliverable', { file: linkTo(event.path, at) })}`, '');
        break;
      case 'lead.session.new':
        out.push(`${time}${t('p.newSession')}`, '');
        break;
      case 'lead.error':
        out.push(`${time}**${t('p.leadError')}**`, '', '```text', String(event.detail ?? '').trim(), '```', '');
        break;
      case 'usage':
        if (event.usage) usage[event.who === 'goldfish' ? 'goldfish' : 'lead'] = addUsage(usage[event.who === 'goldfish' ? 'goldfish' : 'lead'], event.usage);
        break;
      case 'run.end': {
        const key = { done: 'status.done', stopped: 'status.stopped', failed: 'status.failed', 'max-turns': 'status.max-turns', running: 'status.running' }[event.status];
        out.push(`${time}${t('p.actionEnd', { state: key ? t(key) : event.status, turns: t.n('turns', event.turns ?? 0), resume: '' })}`, '');
        break;
      }
      default:
        break;
    }
  }

  const lines = ['lead', 'goldfish'].filter((who) => usage[who]).map((who) => {
    const u = usage[who];
    const extra = [
      typeof u.premiumRequests === 'number' ? t('usage.requests', { n: u.premiumRequests }) : '',
      typeof u.aiCredits === 'number' ? t('usage.credits', { n: Number(u.aiCredits.toFixed(2)) }) : '',
      typeof u.costUsd === 'number' ? t('usage.cost', { n: u.costUsd.toFixed(2) }) : '',
    ].filter(Boolean);
    const tokens = (n) => n.toLocaleString(t.locale);
    return `- ${t('usage.line', { who: t(`usage.${who}`), input: tokens(u.inputTokens), cached: tokens(u.cachedTokens), output: tokens(u.outputTokens) })}${extra.length ? ` · ${extra.join(' · ')}` : ''}`;
  });
  if (lines.length) out.push(`## ${t('md.usage')}`, '', ...lines, '');
  if (help.length) out.push(`## ${t('md.help')}`, '', ...help.map((file) => `- ${linkTo(file, at)}`), '');
  out.push('---', '', `*${t('md.exported', { date: day(now) })}*`, '');
  return out.join('\n');
}

module.exports = { transcriptMarkdown, helpFiles, answerText };
