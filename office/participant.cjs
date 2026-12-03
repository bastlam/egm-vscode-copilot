// @egm-office: Copilot Chat participant that starts an EGM Office action and follows it in the chat.
'use strict';
const vscode = require('vscode');
const path = require('node:path');

const COMMANDS = {
  brainstorm: 'egm-brainstorm', draft: 'egm-draft', review: 'egm-review', 'review-loop': 'egm-review-loop',
  resolve: 'egm-resolve', lite: 'egm-lite', 'drift-report': 'egm-drift-report',
};
const LENS = {
  zoom_out: 'Vue d’ensemble', inventive_catalyst: 'Catalyseur inventif', comprehension: 'Compréhension',
  design_critic: 'Critique de conception', structural: 'Structure', style: 'Style',
  implementation_readiness: 'Prêt à implémenter', codebase_details: 'Détails du code',
};

const HELP = `**EGM Office dans le chat** — l'action tourne dans le bureau animé et je la suis ici.

| Commande | Ce qu'elle lance |
| --- | --- |
| \`/brainstorm <idée>\` | Brainstorm avec 7 goldfish |
| \`/review <document.md>\` | Revue Goldfish (étapes 5 à 9) |
| \`/draft [consignes]\` | Rédaction de la spécification |
| \`/review-loop <document.md>\` | Revue et corrections en boucle |
| \`/resolve <rapport et document>\` | Traitement des constats |
| \`/lite <changement>\` | Protocole rapide |
| \`/drift-report <spécification>\` | Écarts entre spécification et code |
| \`/resume\` | Reprendre une action mise en pause ou interrompue |
| \`/stop\` | Arrêter l'action en cours |

Exemple : \`@egm-office /review docs/designs/export-csv.md\`

Le modèle est celui sélectionné dans le chat (moteur Copilot CLI) ou le dernier modèle Claude choisi dans le bureau
(moteur Claude Code, réglage \`egmOffice.engine\`) ; la langue suit le réglage \`egmOffice.language\`.
Les validations d'EGM s'affichent ici en boutons (et dans le bureau) ; annuler la réponse arrête l'action.
`;

function lens(key) {
  return LENS[key] || key;
}

/** Copilot CLI model for this request: the chat's model when its id is a plain identifier, else auto. */
function modelFor(request) {
  const id = request.model?.id;
  return typeof id === 'string' && /^[\w.-]+$/.test(id) ? id : 'auto';
}

function leadText(output) {
  const text = String(output || '')
    .replace(/```egm-gate[\s\S]*$/, '')
    .replace(/EGM-OFFICE: (WAIT|DONE)\s*$/, '')
    .trim();
  return text.length > 2000 ? `${text.slice(0, 2000)}…` : text;
}

function counts(summary) {
  if (!summary) return '';
  const parts = [[summary.blocker, 'bloquant'], [summary.major, 'majeur'], [summary.nit, 'mineur']]
    .filter(([n]) => n > 0).map(([n, w]) => `${n} ${w}${n > 1 ? 's' : ''}`);
  return parts.length ? parts.join(', ') : 'aucun constat classé';
}

/** Streams the run's progress into the chat response until it ends; gates become buttons. */
function follow(handle, stream, token, api, model) {
  const { run, done, label } = handle;
  const cancel = token.onCancellationRequested(() => api.stop());
  stream.markdown(`**${label}** lancée dans le bureau EGM Office (modèle \`${model}\`).\n\n`);
  stream.button({ command: 'egmOffice.open', title: 'Voir le bureau' });
  const onEvent = (e) => {
    switch (e.type) {
      case 'lead.turn.start':
        stream.progress(`L’éléphant réfléchit (tour ${e.turn})…`);
        break;
      case 'lead.turn.end': {
        if (e.end === 'wait') break;
        const text = leadText(e.output);
        if (text) stream.markdown(`\n${text}\n`);
        break;
      }
      case 'stage':
        stream.markdown(`\n### ${e.label}\n`);
        break;
      case 'goldfish.start':
        stream.progress(`${lens(e.key)} ${e.attempt > 1 ? 'réessaie' : 'au travail'}…`);
        break;
      case 'goldfish.end':
        if (e.status === 'completed') {
          const excerpt = e.summary?.excerpt ? ` — _${e.summary.excerpt}_` : '';
          stream.markdown(`\n- ✅ **${lens(e.key)}** : ${counts(e.summary)}${excerpt} `);
          stream.anchor(vscode.Uri.file(e.report), 'rapport');
        } else if (e.attempt >= 2 || e.attempt === 0) {
          stream.markdown(`\n- ❌ **${lens(e.key)}** : n’a pas pu relire (non compté comme zéro constat).`);
        }
        break;
      case 'gate':
        stream.markdown(`\n\n**L’éléphant vous demande :** ${e.gate.question}\n\n`);
        e.gate.options.forEach((option, i) => {
          stream.button({ command: 'egmOffice.answer', arguments: [`option ${i}: ${option}`, option], title: option });
        });
        stream.progress('En attente de votre réponse (ici ou dans le bureau)…');
        break;
      case 'question':
        stream.markdown(`\n\n**L’éléphant vous demande :** ${e.question}\n\n`);
        stream.button({ command: 'egmOffice.answerPrompt', arguments: [e.question], title: 'Répondre…' });
        stream.progress('En attente de votre réponse (ici ou dans le bureau)…');
        break;
      case 'answer':
        stream.markdown(`\n> Votre réponse : ${e.answer.replace(/^option \d+: /, '')}\n`);
        break;
      case 'lead.error':
        stream.markdown(`\n\n**Erreur du lead :**\n\n\`\`\`text\n${String(e.detail || '').slice(-1500)}\n\`\`\`\n`);
        break;
      default:
        break;
    }
  };
  run.on('event', onEvent);
  return done.then((status) => {
    run.off('event', onEvent);
    cancel.dispose();
    const end = status === 'done'
      ? 'Action terminée.'
      : `Action ${api.STATUS_WORDS[status] ?? status} : elle peut être reprise avec \`@egm-office /resume\`.`;
    stream.markdown(`\n\n**${end}**\n`);
    return { metadata: { status } };
  });
}

function registerParticipant(context, api) {
  const handler = async (request, chatContext, stream, token) => {
    const command = request.command;
    if (!command) {
      stream.markdown(HELP);
      stream.button({ command: 'egmOffice.open', title: 'Ouvrir le bureau' });
      return {};
    }
    if (command === 'stop') {
      api.stop();
      stream.markdown('Action en cours arrêtée (les rapports déjà écrits restent sur le disque).');
      return {};
    }
    const current = api.getCurrent();
    if (current && !current.finished) {
      stream.markdown('Une action EGM Office est déjà en cours : arrêtez-la (`@egm-office /stop`) ou attendez sa fin.');
      stream.button({ command: 'egmOffice.open', title: 'Voir le bureau' });
      return {};
    }
    const folder = (vscode.workspace.workspaceFolders ?? [])[0]?.uri.fsPath;
    if (!folder) {
      stream.markdown('Ouvrez d’abord le dossier du projet dans VS Code.');
      return {};
    }
    const runtime = api.findRuntime(folder);
    if (!runtime) {
      stream.markdown('EGM n’est pas installé pour ce projet ni pour l’utilisateur : lancez `install-egm.ps1` ou `install.ps1` avec `--with-office`.');
      return {};
    }
    const mod = await api.loadEngine(context);
    if (!mod) return {};
    let handle;
    // The chat's model is a Copilot model: on Claude Code, the last Claude model chosen in the office.
    const model = api.engine?.() === 'claude' ? (api.claudeModel?.() ?? 'auto') : modelFor(request);
    if (command === 'resume') {
      handle = await api.resumeRun(context, { askInChat: true });
      if (!handle) {
        stream.markdown('Aucune action reprise.');
        return {};
      }
      return follow(handle, stream, token, api, handle.run.options.model);
    }
    const workflow = COMMANDS[command];
    if (!workflow) {
      stream.markdown(HELP);
      return {};
    }
    const language = await api.pickLanguage(context);
    if (!language) return {};
    const action = api.ACTIONS.find((a) => a.workflow === workflow);
    handle = api.launch(context, mod, {
      folder, runtime, workflow, label: action?.label ?? workflow, args: request.prompt.trim(), model, language, askInChat: true,
    });
    if (!handle) {
      stream.markdown('Action non lancée : le moteur configuré (`egmOffice.engine`) est introuvable.');
      return {};
    }
    return follow(handle, stream, token, api, model);
  };
  const participant = vscode.chat.createChatParticipant('egm-vscode-copilot.egm-office', handler);
  participant.iconPath = vscode.Uri.file(path.join(context.extensionPath, 'media', 'icon.png'));
  return participant;
}

module.exports = { registerParticipant, modelFor, leadText, counts, COMMANDS };
