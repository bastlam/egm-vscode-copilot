// EGM Office demo: a scripted brainstorm and a scripted review, played by the panel itself. No
// engine, no model, no token: the same events as a real action, with made-up reports.
(function () {
  'use strict';
  const LENSES7 = ['zoom_out', 'inventive_catalyst', 'design_critic', 'structural', 'comprehension', 'implementation_readiness', 'codebase_details'];

  /** Texts of the demo, in French or English (other interface languages get English). */
  const TEXT = {
    fr: {
      project: 'boutique-en-ligne (démo)',
      brainstorm: 'Démo — Brainstorm',
      review: 'Démo — Revue',
      model: 'démo, aucun jeton',
      bIdea: 'Exporter les commandes en CSV pour la comptabilité.\nAujourd’hui, la comptabilité ressaisit chaque mois les commandes à la main dans son logiciel.\nIdée : un export filtré par période, réservé aux rôles comptables.',
      bTurn1: 'Démo : rien n’est envoyé à un modèle.\n\nJe reformule l’idée en problème : la comptabilité ressaisit les commandes chaque mois. Hypothèse de départ : un export CSV filtré par période. Je lance sept goldfish, chacun avec une lentille différente et un contexte vierge.\n\nEGM-OFFICE: WAIT',
      bTurn2: 'Les sept rapports sont arrivés. J’en ai fait une synthèse et un brief dans docs/brief-export.md.',
      bGate: 'Brainstorm terminé : 3 bloquants, 12 majeurs, 11 mineurs. Le brief est prêt. Que faire ?',
      bOptions: ['Valider le brief et passer à la conception', 'Retravailler le brief avec l’agent', 'Mettre en pause'],
      bTurn3: 'Brief validé. Il reste un point ouvert à trancher avant la conception.',
      bGate2: 'Le brief laisse ouvert le sort des commandes remboursées. Les inclure dans l’export ?',
      bOptions2: ['Oui, avec une colonne « remboursée »', 'Non, seulement les commandes payées', 'Laisser le point ouvert pour la conception'],
      bTurn4: 'Noté dans le brief. La démo s’arrête ici : avec une vraie action, l’éléphant passerait au document de conception (egm-design).\n\nEGM-OFFICE: DONE',
      rTurn1: 'Démo : rien n’est envoyé à un modèle.\n\nPortée de l’étape 7 : lignes 1 à 120 de docs/design-export.md. Je lance trois goldfish indépendants.\n\nEGM-OFFICE: WAIT',
      rTurn2: 'Synthèse écrite dans docs/critic_report.md.',
      rGate: 'Étape 7 (revue critique) terminée : 3 bloquants, 9 majeurs, 7 mineurs dans critic_report.md. Comment poursuivre ?',
      rOptions: ['Passer à l’étape 8 : revue de la vue d’ensemble', 'Résoudre les constats avec l’agent', 'Mettre la revue en pause'],
      rTurn3: 'Constats enregistrés. Avant de continuer, une dernière question.',
      rGate2: 'Les 3 bloquants de critic_report.md restent ouverts. Les garder pour la prochaine revue ?',
      rOptions2: ['Oui, les garder ouverts', 'Non, les marquer comme acceptés'],
      rTurn4: 'Noté. La démo s’arrête ici : avec une vraie action, l’éléphant continuerait le workflow.\n\nEGM-OFFICE: DONE',
      helpModel: 'démo, aucun jeton',
      activity: {
        leadThought: 'Je relis le document et les consignes de l’étape avant de choisir les relecteurs.',
        leadThought2: 'Trois lentilles suffisent ici : conception, structure, style. J’écris leurs consignes.',
        leadMessage: 'Les relecteurs sont lancés ; j’attends leurs rapports.',
        fishThought: 'Je commence par lire le document en entier, puis je vérifie ce qu’il affirme dans le code.',
        fishThought2: 'Le module d’export PDF n’existe pas encore : le document le présente pourtant comme acquis.',
        excerpt: '# Export des commandes\n\n## Objectif\nPermettre d’exporter les commandes en CSV et en PDF…',
        written: 'Fichier écrit.',
        missing: 'Fichier introuvable : src/export/pdf.ts',
        webQuery: 'export comptable commandes remboursées bonnes pratiques',
        webFound: '3 résultats : avoirs en comptabilité, exports par période, commandes annulées.',
        synthThought: 'Je rassemble les rapports avant d’écrire la synthèse.',
        history: 'a1b2c3d Export : CSV d’abord\n9f8e7d6 Commandes : modèle de données',
        refunds: 'src/orders/order.ts:9:  refundedAt?: Date',
        pauseThought: 'Je note où nous en sommes, pour reprendre au même endroit.',
        lastThought: 'Je note la réponse avant de continuer.',
      },
      opinion: {
        heading: 'Votre réponse',
        reply: ['Première option', 'Le besoin est mensuel et ne concerne que deux personnes : inutile d’en faire plus.', 'Demander au comptable si une colonne de plus passe.', 'Nadia, 23 décembre'],
        text: (question, options) => `# Votre avis sur une question\n\n_Exemple de la démo, écrit d’avance : aucun modèle n’a été appelé._\n\n## Le projet et l’étude\n\nUne boutique en ligne. La comptabilité ressaisit chaque mois les commandes à la main ; l’étude porte sur un export CSV.\n\n## La question, mot pour mot\n\n> ${question}\n\n${options}\n\n## Ce qu’il faut savoir pour répondre\n\n- **Usage** : l’export sert une fois par mois, à deux personnes. (docs/design-export.md, Objectif)\n- **Remboursements** : leur volume n’est chiffré nulle part.\n\n## Ce qu’on ne sait pas\n\n- Le logiciel comptable accepte-t-il une colonne de plus ?\n\n## Votre réponse\n\n- **Votre choix** : \n- **Pourquoi** : \n- **Conditions ou points à vérifier** : \n- **Nom et date** : \n`,
      },
      helpCost: 'aucune requête en démo',
      helpIntro: 'Démo : je ne lis rien, cette réponse est écrite d’avance.\n\n',
      help: {
        brainstorm: [
          'Les 3 bloquants portent sur la conception (autorisation, section absente), pas sur le besoin lui-même : vous pouvez **valider le brief**. Gardez en tête le point ouvert des commandes remboursées : il faudra le trancher avant la conception.\n\n```answer\nValider le brief et traiter d’abord le point des commandes remboursées.\n```',
          'Pour la comptabilité, un remboursement est une écriture à part entière : les **inclure avec une colonne** garde l’export fidèle aux comptes, et le lecteur filtre s’il le souhaite.\n\n```answer\nOui, avec une colonne « remboursée » et la date du remboursement.\n```',
        ],
        review: [
          'Les bloquants de critic_report.md sont de deux sortes : l’autorisation manquante est un défaut de conception, la section absente un défaut de forme. Les **résoudre avec l’agent** maintenant évite de les retrouver à l’étape 8.\n\n```answer\nRésoudre d’abord le bloquant d’autorisation, puis passer à l’étape 8.\n```',
          'Gardez-les **ouverts** : un constat marqué accepté sans correction ne sera plus relu par les goldfish suivants.\n\n```answer\nOui, les garder ouverts.\n```',
        ],
      },
      helpResumed: 'Je reprends notre conversation précédente. Attention : le document et les rapports ont pu changer depuis ; avec une vraie action, je les relirais.\n\n',
      helpMore: 'En démo, je ne réfléchis pas vraiment : avec une vraie action, je lirais la question, le document et les rapports des goldfish pour vous répondre.',
      excerpts: {
        zoom_out: 'Le vrai besoin est la clôture mensuelle : un export planifié suffit peut-être.',
        inventive_catalyst: 'Faux compromis : export rapide ou export sûr ? Les deux, en flux.',
        design_critic: 'Authentification sans autorisation : tout utilisateur exporte toutes les commandes.',
        structural: 'Section « Alternatives envisagées » absente.',
        comprehension: '« Réconciliation » n’est défini nulle part : un lecteur neuf décroche.',
        implementation_readiness: 'Aucun critère d’acceptation pour les commandes remboursées.',
        codebase_details: 'orders/export.py existe déjà : le réutiliser plutôt que d’en écrire un second.',
        style: '« Vraiment pénible » : formulation subjective, à remplacer par un fait.',
      },
      lenses: {
        zoom_out: 'Vue d’ensemble', inventive_catalyst: 'Catalyseur inventif', design_critic: 'Critique de conception', structural: 'Structure',
        comprehension: 'Compréhension', implementation_readiness: 'Prêt à implémenter', codebase_details: 'Détails du code', style: 'Style',
      },
      severity: { blocker: 'Bloquant', major: 'Majeur', nit: 'Mineur' },
      more: [
        'Le document ne dit pas ce qui se passe quand l’export échoue à mi-chemin.',
        'Un exemple de fichier produit aiderait le lecteur.',
        'La volumétrie attendue (nombre de commandes par mois) n’est pas donnée.',
        'Deux termes désignent la même chose : « commande » et « vente ».',
        'Le format des montants (séparateur décimal, devise) n’est pas fixé.',
      ],
      reportTitle: (lens) => `Rapport goldfish (démo) : ${lens}`,
      reportNote: 'Rapport fictif de la démo d’EGM Office : aucun modèle n’a été appelé.',
      findings: 'Constats',
      holds: 'Ce qui tient',
      holdsItem: 'Le périmètre est court et clair.',
      brief: '# Brief (démo) : export des commandes\n\n> Document fictif de la démo d’EGM Office.\n\n## Problème\n\nLa comptabilité ressaisit chaque mois les commandes à la main.\n\n## Proposition\n\nUn export CSV planifié, filtré par période, réservé aux rôles comptables.\n\n## Points ouverts\n\n- Commandes remboursées : incluses ou non ?\n- Fuseau horaire des dates.\n',
      design: '# Conception (démo) : export des commandes\n\n> Document fictif de la démo d’EGM Office.\n\n## Objectif\n\nPermettre à la comptabilité d’exporter les commandes d’une période en CSV.\n\n## Solution\n\nUn bouton « Exporter » sur la liste des commandes, ouvert à tout utilisateur connecté, produit un fichier CSV des commandes filtrées.\n\n## Points ouverts\n\n- Commandes remboursées : incluses ou non ?\n',
      critic: '# Rapport critique (démo)\n\n> Document fictif de la démo d’EGM Office.\n\n| Gravité | Constat |\n| --- | --- |\n| Bloquant | Authentification sans autorisation |\n| Bloquant | Section « Alternatives envisagées » absente |\n| Majeur | « Vraiment pénible » : formulation subjective |\n',
    },
    en: {
      project: 'online-shop (demo)',
      brainstorm: 'Demo — Brainstorm',
      review: 'Demo — Review',
      model: 'demo, no token',
      bIdea: 'Export the orders as CSV for accounting.\nToday, accounting types every month’s orders again by hand into its software.\nIdea: an export filtered by period, for accounting roles only.',
      bTurn1: 'Demo: nothing is sent to a model.\n\nI restate the idea as a problem: accounting types the orders again every month. Starting assumption: a CSV export filtered by period. I start seven goldfish, each with a different lens and a fresh context.\n\nEGM-OFFICE: WAIT',
      bTurn2: 'The seven reports are in. I wrote a synthesis and a brief in docs/brief-export.md.',
      bGate: 'Brainstorm done: 3 blockers, 12 major, 11 minor. The brief is ready. What next?',
      bOptions: ['Approve the brief and go on to the design', 'Rework the brief with the agent', 'Pause'],
      bTurn3: 'Brief approved. One open point remains to settle before the design.',
      bGate2: 'The brief leaves refunded orders open. Include them in the export?',
      bOptions2: ['Yes, with a “refunded” column', 'No, paid orders only', 'Leave it open for the design'],
      bTurn4: 'Noted in the brief. The demo stops here: in a real action, the elephant would move on to the design document (egm-design).\n\nEGM-OFFICE: DONE',
      rTurn1: 'Demo: nothing is sent to a model.\n\nScope of step 7: lines 1 to 120 of docs/design-export.md. I start three independent goldfish.\n\nEGM-OFFICE: WAIT',
      rTurn2: 'Synthesis written to docs/critic_report.md.',
      rGate: 'Step 7 (critical review) done: 3 blockers, 9 major, 7 minor in critic_report.md. How to go on?',
      rOptions: ['Go on to step 8: big-picture review', 'Resolve the findings with the agent', 'Pause the review'],
      rTurn3: 'Findings recorded. One last question before going on.',
      rGate2: 'The 3 blockers of critic_report.md are still open. Keep them for the next review?',
      rOptions2: ['Yes, keep them open', 'No, mark them as accepted'],
      rTurn4: 'Noted. The demo stops here: in a real action the elephant would go on with the workflow.\n\nEGM-OFFICE: DONE',
      helpModel: 'demo, no token',
      activity: {
        leadThought: 'I read the document and the step’s instructions again before choosing the reviewers.',
        leadThought2: 'Three lenses are enough here: design, structure, style. I write their instructions.',
        leadMessage: 'The reviewers are on their way; I wait for their reports.',
        fishThought: 'I start by reading the whole document, then I check what it claims in the code.',
        fishThought2: 'The PDF export module does not exist yet, though the document takes it for granted.',
        excerpt: '# Order export\n\n## Goal\nLet orders be exported as CSV and PDF…',
        written: 'File written.',
        missing: 'File not found: src/export/pdf.ts',
        webQuery: 'accounting export refunded orders best practices',
        webFound: '3 results: credit notes in accounting, exports by period, cancelled orders.',
        synthThought: 'I gather the reports before writing the synthesis.',
        history: 'a1b2c3d Export: CSV first\n9f8e7d6 Orders: data model',
        refunds: 'src/orders/order.ts:9:  refundedAt?: Date',
        pauseThought: 'I note where we stand, to resume at the same point.',
        lastThought: 'I note the answer before going on.',
      },
      opinion: {
        heading: 'Your answer',
        reply: ['First option', 'It is needed once a month, by two people: no need for more.', 'Ask accounting whether one more column is accepted.', 'Nadia, 23 December'],
        text: (question, options) => `# Your opinion on a question\n\n_Example from the demo, written in advance: no model was called._\n\n## The project and the study\n\nAn online shop. Accounting types the orders again by hand every month; the study is about a CSV export.\n\n## The question, word for word\n\n> ${question}\n\n${options}\n\n## What to know before answering\n\n- **Use**: the export serves two people, once a month. (docs/design-export.md, Goal)\n- **Refunds**: their volume is not given anywhere.\n\n## What we do not know\n\n- Does the accounting software accept one more column?\n\n## Your answer\n\n- **Your choice** : \n- **Why** : \n- **Conditions, or points to check** : \n- **Name and date** : \n`,
      },
      helpCost: 'no request in the demo',
      helpIntro: 'Demo: I read nothing, this answer is written in advance.\n\n',
      help: {
        brainstorm: [
          'The 3 blockers are about the design (authorization, a missing section), not the need itself: you can **approve the brief**. Keep the open point of refunded orders in mind: it must be settled before the design.\n\n```answer\nApprove the brief and settle refunded orders first.\n```',
          'For accounting, a refund is an entry of its own: **including them with a column** keeps the export true to the books, and the reader filters if needed.\n\n```answer\nYes, with a “refunded” column and the refund date.\n```',
        ],
        review: [
          'The blockers of critic_report.md are of two kinds: the missing authorization is a design flaw, the missing section a matter of form. **Resolving them with the agent** now avoids meeting them again at step 8.\n\n```answer\nResolve the authorization blocker first, then go on to step 8.\n```',
          'Keep them **open**: a finding marked as accepted without a fix is no longer read by the next goldfish.\n\n```answer\nYes, keep them open.\n```',
        ],
      },
      helpResumed: 'Resuming our previous conversation. Mind that the document and the reports may have changed since; in a real action I would read them again.\n\n',
      helpMore: 'In the demo I do not really think: in a real action I would read the question, the document and the goldfish reports to answer you.',
      excerpts: {
        zoom_out: 'The real need is the monthly closing: a scheduled export may be enough.',
        inventive_catalyst: 'False trade-off: fast export or safe export? Both, as a stream.',
        design_critic: 'Authentication without authorization: any user exports every order.',
        structural: 'No “Alternatives considered” section.',
        comprehension: '“Reconciliation” is never defined: a new reader gets lost.',
        implementation_readiness: 'No acceptance criterion for refunded orders.',
        codebase_details: 'orders/export.py already exists: reuse it instead of writing a second one.',
        style: '“Really annoying”: subjective wording, replace it with a fact.',
      },
      lenses: {
        zoom_out: 'Zoom out', inventive_catalyst: 'Inventive catalyst', design_critic: 'Design critic', structural: 'Structure',
        comprehension: 'Comprehension', implementation_readiness: 'Implementation readiness', codebase_details: 'Codebase details', style: 'Style',
      },
      severity: { blocker: 'Blocker', major: 'Major', nit: 'Minor' },
      more: [
        'The document does not say what happens when the export fails halfway.',
        'A sample of the produced file would help the reader.',
        'The expected volume (orders per month) is not given.',
        'Two terms name the same thing: “order” and “sale”.',
        'The format of amounts (decimal separator, currency) is not set.',
      ],
      reportTitle: (lens) => `Goldfish report (demo): ${lens}`,
      reportNote: 'Made-up report of the EGM Office demo: no model was called.',
      findings: 'Findings',
      holds: 'What holds',
      holdsItem: 'The scope is short and clear.',
      brief: '# Brief (demo): order export\n\n> Made-up document of the EGM Office demo.\n\n## Problem\n\nEvery month, accounting types the orders in again by hand.\n\n## Proposal\n\nA scheduled CSV export, filtered by period, for accounting roles only.\n\n## Open points\n\n- Refunded orders: in or out?\n- Time zone of the dates.\n',
      design: '# Design (demo): order export\n\n> Made-up document of the EGM Office demo.\n\n## Goal\n\nLet accounting export a period’s orders as CSV.\n\n## Solution\n\nAn « Export » button on the order list, open to any signed-in user, writes a CSV file of the filtered orders.\n\n## Open points\n\n- Refunded orders: included or not?\n',
      critic: '# Critical report (demo)\n\n> Made-up document of the EGM Office demo.\n\n| Severity | Finding |\n| --- | --- |\n| Blocker | Authentication without authorization |\n| Blocker | No “Alternatives considered” section |\n| Major | “Really annoying”: subjective wording |\n',
    },
  };

  const COUNTS = {
    zoom_out: [0, 1, 2], inventive_catalyst: [0, 2, 1], design_critic: [2, 3, 1], structural: [1, 2, 3],
    comprehension: [0, 1, 1], implementation_readiness: [0, 2, 1], codebase_details: [0, 1, 2], style: [0, 4, 3],
  };

  /** A made-up report whose findings match the counts shown in the panel (the first one is the excerpt). */
  function reportText(x, key, [blocker, major, nit]) {
    const levels = [...Array(blocker).fill('blocker'), ...Array(major).fill('major'), ...Array(nit).fill('nit')];
    const items = levels.map((level, i) => `${i + 1}. **${x.severity[level]}** — ${i === 0 ? x.excerpts[key] : x.more[(i - 1) % x.more.length]}`);
    return `# ${x.reportTitle(x.lenses[key])}

> ${x.reportNote}

## ${x.findings}

${items.join('\n')}

## ${x.holds}

- ${x.holdsItem}
`;
  }

  /**
   * The demo `name` (brainstorm | review) in the language `lang`: the reset message, the steps
   * ([ms after the previous one, event], { waitAnswer: true } after each question, and for a
   * brainstorm { ask: idea } first, its idea filled in the office's text box), and
   * the made-up files the panel may read (path -> markdown).
   */
  function demo(name, lang) {
    const x = TEXT[String(lang || '').slice(0, 2)] || TEXT.en;
    const review = name === 'review';
    const workflow = review ? 'egm-review' : 'egm-brainstorm';
    const lenses = review ? ['design_critic', 'structural', 'style'] : LENSES7;
    const files = {};
    const ends = lenses.map((key, i) => {
      const report = `.egm-office/demo/${name}/${key}.md`;
      const [blocker, major, nit] = COUNTS[key];
      files[report] = reportText(x, key, [blocker, major, nit]);
      return [i === 0 ? (review ? 6500 : 8500) : 900, {
        type: 'goldfish.end', id: `01-${key}`, key, status: 'completed', attempt: 1, ms: 14000 + i * 1300, report,
        summary: { blocker, major, nit, excerpt: x.excerpts[key] },
      }];
    });
    const deliverable = review ? 'docs/critic_report.md' : 'docs/brief-export.md';
    files[deliverable] = review ? x.critic : x.brief;
    // The document a review reads: first among the Elephant's files, as in a real review.
    const target = 'docs/design-export.md';
    if (review) files[target] = x.design;
    // A brainstorm starts like a real one: its idea, typed in the office (here, filled in already).
    const steps = [
      ...(review ? [] : [{ ask: x.bIdea }]),
      [0, { type: 'run.start', model: x.model, workflow }],
      [100, { type: 'stage', stage: review ? '7' : 'brainstorm', label: '' }],
      ...(review ? [[100, { type: 'source', path: target, role: 'target' }]] : []),
      [100, { type: 'lead.turn.start', turn: 1 }],
      // The Elephant's turns last long enough to see what it does (activity below: reading, the
      // web, writing…), each posture held a few seconds as in a real action.
      [turnMs(name, 1), { type: 'lead.turn.end', turn: 1, ms: turnMs(name, 1), end: 'wait', output: review ? x.rTurn1 : x.bTurn1 }],
      ...lenses.map((key, i) => [i === 0 ? 200 : 350, { type: 'goldfish.start', id: `01-${key}`, key, title: key, attempt: 1, ...(review ? {} : { mode: 'brainstorm' }) }]),
      ...ends,
      [1500, { type: 'lead.turn.start', turn: 2 }],
      [turnMs(name, 2), { type: 'lead.turn.end', turn: 2, ms: turnMs(name, 2), end: 'gate', output: review ? x.rTurn2 : x.bTurn2 }],
      [100, { type: 'deliverable', path: deliverable, turn: 2 }],
      [100, { type: 'gate', gate: { question: review ? x.rGate : x.bGate, options: review ? x.rOptions : x.bOptions } }],
      { waitAnswer: true },
      [300, { type: 'lead.turn.start', turn: 3 }],
      // A second question, so that « Resume the previous conversation » of the dunce's help shows.
      [turnMs(name, 3), { type: 'lead.turn.end', turn: 3, ms: turnMs(name, 3), end: 'gate', output: review ? x.rTurn3 : x.bTurn3 }],
      [100, { type: 'gate', gate: { question: review ? x.rGate2 : x.bGate2, options: review ? x.rOptions2 : x.bOptions2 } }],
      { waitAnswer: true },
      [300, { type: 'lead.turn.start', turn: 4 }],
      [turnMs(name, 4), { type: 'lead.turn.end', turn: 4, ms: turnMs(name, 4), end: 'done', output: review ? x.rTurn4 : x.bTurn4 }],
      [200, { type: 'run.end', status: 'done', turns: 4 }],
    ];
    return {
      reset: { type: 'reset', action: review ? x.review : x.brainstorm, workflow, model: x.model, project: x.project },
      steps,
      files,
      // The frieze of EGM's path as the extension would work it out (flow.cjs): a review of a
      // design written elsewhere, or a brainstorm; then, once it ends, the next step to start.
      flow: { type: 'flow', workflow, steps: review
        ? [{ key: 'brainstorm', state: 'skipped' }, { key: 'draft', state: 'skipped', doc: target }, { key: 'review', state: 'current' }, { key: 'resolve', state: 'todo' }]
        : [{ key: 'brainstorm', state: 'current' }, { key: 'draft', state: 'todo' }, { key: 'review', state: 'todo' }, { key: 'resolve', state: 'todo' }] },
      flowEnd: { type: 'flow', workflow, steps: review
        ? [{ key: 'brainstorm', state: 'skipped' }, { key: 'draft', state: 'skipped', doc: target }, { key: 'review', state: 'done', doc: deliverable }, { key: 'resolve', state: 'next' }]
        : [{ key: 'brainstorm', state: 'done', doc: deliverable }, { key: 'draft', state: 'next' }, { key: 'review', state: 'todo' }, { key: 'resolve', state: 'todo' }] },
      // « What next? » as the extension would work it out (next.cjs): read, then the usual next action.
      next: { type: 'next', workflow, steps: [
        { kind: 'read', path: deliverable },
        review ? { kind: 'action', workflow: 'egm-resolve', report: deliverable } : { kind: 'action', workflow: 'egm-draft', source: deliverable },
      ] },
    };
  }

  /**
   * The dunce's help in the demo (it plays the extension's part, see panel.js demoAnswers):
   * `question` counts the demo's questions from 0, `first` is the conversation's first message,
   * `resumed` the first message of a resumed conversation. Written in advance: no model reads.
   */
  function helpReply(name, lang, { question = 0, first = true, resumed = false } = {}) {
    const x = TEXT[String(lang || '').slice(0, 2)] || TEXT.en;
    const own = x.help[name]?.[question];
    if (resumed) return x.helpIntro + x.helpResumed + (own || x.helpMore);
    return x.helpIntro + (first && own ? own : x.helpMore);
  }

  /** The document of « Ask someone's opinion » in the demo, about the question shown. */
  function opinion(lang, question, options) {
    const x = (TEXT[String(lang || '').slice(0, 2)] || TEXT.en).opinion;
    return { heading: x.heading, file: '.egm-office/runs/demo/opinions/01.md', text: x.text(question, (options || []).map((o, i) => `${i + 1}. ${o}`).join('\n')) };
  }

  /** The model list and cost the demo shows in the help. */
  function helpModels(lang) {
    const x = TEXT[String(lang || '').slice(0, 2)] || TEXT.en;
    return { models: [{ id: 'demo', label: x.helpModel }], selected: 'demo', cost: x.helpCost };
  }

  /**
   * What the Elephant (a turn) or a Goldfish (a review) does in the demo's live activity: made-up
   * thoughts, tools and results, played one by one by panel.js. Written in advance: no model runs.
   */
  function activity(event, lang, name = 'review', answer = '') {
    const a = (TEXT[String(lang || '').slice(0, 2)] || TEXT.en).activity;
    if (event.type === 'lead.turn.start') return leadActivity(a, event.turn, name, answer);
    if (event.type === 'goldfish.start') {
      // Spaced out as the Elephant's are, so that each posture shows at its desk (scene.js).
      return [
        { wait: 300, kind: 'thought', text: a.fishThought },
        { wait: 1000, kind: 'tool', tool: 'Read', text: 'docs/design-export.md' },
        { wait: 300, kind: 'output', text: a.excerpt },
        { wait: 2200, kind: 'tool', tool: 'WebFetch', text: 'https://www.rfc-editor.org/rfc/rfc4180' },
        { wait: 2000, kind: 'tool', tool: 'Glob', text: 'src/**/*.ts' },
        { wait: 300, kind: 'output', text: 'src/export/csv.ts\nsrc/orders/order.ts' },
        { wait: 1000, kind: 'tool', tool: 'Read', text: 'src/export/pdf.ts' },
        { wait: 300, kind: 'output', text: a.missing, error: true },
        { wait: 1500, kind: 'thought', text: a.fishThought2 },
      ];
    }
    return [];
  }

  /**
   * The Elephant's made-up activity in turn `turn` of the demo `name`: { wait } is the time before
   * each line (ms), long enough between postures (reading, writing, a command, the web, thinking)
   * for the office to show each one (scene.js holds a posture 3.5 s at least). Turns 3 and 4 follow
   * the answer to the question before them (`option N: …`): each option shows another posture.
   */
  function leadActivity(a, turn, name, answer = '') {
    const review = name === 'review';
    const deliverable = review ? 'docs/critic_report.md' : 'docs/brief-export.md';
    const write = (file) => [{ wait: 3800, kind: 'tool', tool: 'Edit', text: file }, { wait: 500, kind: 'output', text: a.written }];
    if (turn === 1) {
      return [
        { wait: 300, kind: 'thought', text: a.leadThought },
        { wait: 3800, kind: 'tool', tool: 'Read', text: 'docs/design-export.md' },
        { wait: 600, kind: 'output', text: a.excerpt },
        { wait: 1200, kind: 'tool', tool: 'Grep', text: 'export  (src)' },
        { wait: 400, kind: 'output', text: 'src/export/csv.ts:12: export function exportCsv(rows)\nsrc/orders/order.ts:4: export interface Order' },
        { wait: 1500, kind: 'tool', tool: 'Write', text: '.egm-office/runs/demo/dispatch/01-design_critic.json' },
        { wait: 400, kind: 'output', text: a.written },
        { wait: 1200, kind: 'text', text: a.leadMessage },
      ];
    }
    if (turn === 2) {
      return [
        { wait: 300, kind: 'thought', text: a.synthThought },
        { wait: 3800, kind: 'tool', tool: 'Read', text: `.egm-office/demo/${name}/design_critic.md` },
        { wait: 3700, kind: 'tool', tool: 'Write', text: deliverable },
        { wait: 400, kind: 'output', text: a.written },
      ];
    }
    const option = Number(/^option (\d+)/.exec(String(answer))?.[1] ?? -1);
    const think = (text) => [{ wait: 300, kind: 'thought', text }];
    let doing;
    if (turn === 3) {
      // First question: go on (reading), rework with the agent (writing), pause (thinking).
      doing = option === 0 ? [{ wait: 3800, kind: 'tool', tool: 'Read', text: 'docs/design-export.md' }, { wait: 600, kind: 'output', text: a.excerpt }]
        : option === 1 ? write(review ? 'docs/design-export.md' : deliverable)
          : think(a.pauseThought);
    } else if (review) {
      // Keep the blockers open (a command: the report kept in git), or mark them accepted (writing).
      doing = option === 0
        ? [{ wait: 3800, kind: 'tool', tool: 'Bash', text: 'git log --oneline -3 -- docs/critic_report.md' }, { wait: 600, kind: 'output', text: a.history }]
        : write(deliverable);
    } else {
      // Refunded orders: look for them in the code (reading), on the web, or note them in the brief.
      doing = option === 0 ? [{ wait: 3800, kind: 'tool', tool: 'Grep', text: 'refund  (src)' }, { wait: 600, kind: 'output', text: a.refunds }]
        : option === 1 ? [{ wait: 3800, kind: 'tool', tool: 'WebSearch', text: a.webQuery }, { wait: 600, kind: 'output', text: a.webFound }]
          : write(deliverable);
    }
    return [...think(a.lastThought), ...doing];
  }

  /**
   * How long the Elephant's turn `turn` lasts in the demo `name` (ms): its longest activity (turns
   * 3 and 4 depend on the answer), and a little more.
   */
  function turnMs(name, turn) {
    const length = (answer) => leadActivity(TEXT.en.activity, turn, name, answer).reduce((sum, line) => sum + line.wait, 0);
    return Math.max(...['', 'option 0', 'option 1', 'option 2'].map(length)) + 1500;
  }

  /** « Open a reply received » in the demo: the same document, filled in by a colleague. */
  function opinionReply(lang, text, fill, read) {
    const { reply } = (TEXT[String(lang || '').slice(0, 2)] || TEXT.en).opinion;
    const changes = read(text).fields.map((field, index) => ({ index, was: field.value, value: reply[index] ?? '' }));
    return { file: '.egm-office/runs/demo/opinions/02-reply-01.md', text: fill(text, changes).text, name: reply[3] };
  }

  window.EGMDemo = { demo, activity, helpReply, helpModels, opinion, opinionReply, names: ['brainstorm', 'review'] };
}());
