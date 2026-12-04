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
      bTurn1: 'Démo : rien n’est envoyé à un modèle.\n\nHypothèse retenue : un export des commandes en CSV pour la comptabilité. Je lance sept goldfish, chacun avec une lentille différente et un contexte vierge.\n\nEGM-OFFICE: WAIT',
      bTurn2: 'Les sept rapports sont arrivés. J’en ai fait une synthèse et un brief dans docs/brief-export.md.',
      bGate: 'Brainstorm terminé : 3 bloquants, 12 majeurs, 11 mineurs. Le brief est prêt. Que faire ?',
      bOptions: ['Valider le brief et passer à la conception', 'Retravailler le brief avec l’agent', 'Mettre en pause'],
      bTurn3: 'Brief validé. Prochaine étape : le document de conception (egm-design).\n\nEGM-OFFICE: DONE',
      rTurn1: 'Démo : rien n’est envoyé à un modèle.\n\nPortée de l’étape 7 : lignes 1 à 120 de docs/design-export.md. Je lance trois goldfish indépendants.\n\nEGM-OFFICE: WAIT',
      rTurn2: 'Synthèse écrite dans docs/critic_report.md.',
      rGate: 'Étape 7 (revue critique) terminée : 3 bloquants, 9 majeurs, 7 mineurs dans critic_report.md. Comment poursuivre ?',
      rOptions: ['Passer à l’étape 8 : revue de la vue d’ensemble', 'Résoudre les constats avec l’agent', 'Mettre la revue en pause'],
      rTurn3: 'Constats enregistrés. La démo s’arrête ici : avec une vraie action, l’éléphant continuerait le workflow.\n\nEGM-OFFICE: DONE',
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
      critic: '# Rapport critique (démo)\n\n> Document fictif de la démo d’EGM Office.\n\n| Gravité | Constat |\n| --- | --- |\n| Bloquant | Authentification sans autorisation |\n| Bloquant | Section « Alternatives envisagées » absente |\n| Majeur | « Vraiment pénible » : formulation subjective |\n',
    },
    en: {
      project: 'online-shop (demo)',
      brainstorm: 'Demo — Brainstorm',
      review: 'Demo — Review',
      model: 'demo, no token',
      bTurn1: 'Demo: nothing is sent to a model.\n\nHypothesis kept: a CSV export of the orders for accounting. I start seven goldfish, each with its own lens and a fresh context.\n\nEGM-OFFICE: WAIT',
      bTurn2: 'The seven reports are in. I wrote a synthesis and a brief in docs/brief-export.md.',
      bGate: 'Brainstorm done: 3 blockers, 12 major, 11 minor. The brief is ready. What next?',
      bOptions: ['Approve the brief and go on to the design', 'Rework the brief with the agent', 'Pause'],
      bTurn3: 'Brief approved. Next step: the design document (egm-design).\n\nEGM-OFFICE: DONE',
      rTurn1: 'Demo: nothing is sent to a model.\n\nScope of step 7: lines 1 to 120 of docs/design-export.md. I start three independent goldfish.\n\nEGM-OFFICE: WAIT',
      rTurn2: 'Synthesis written to docs/critic_report.md.',
      rGate: 'Step 7 (critical review) done: 3 blockers, 9 major, 7 minor in critic_report.md. How to go on?',
      rOptions: ['Go on to step 8: big-picture review', 'Resolve the findings with the agent', 'Pause the review'],
      rTurn3: 'Findings recorded. The demo stops here: in a real action the elephant would go on with the workflow.\n\nEGM-OFFICE: DONE',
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
   * ([ms after the previous one, event], with { gate: true } after the question it waits on), and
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
    const steps = [
      [0, { type: 'run.start', model: x.model, workflow }],
      [100, { type: 'stage', stage: review ? '7' : 'brainstorm', label: '' }],
      [100, { type: 'lead.turn.start', turn: 1 }],
      [2500, { type: 'lead.turn.end', turn: 1, ms: 2500, end: 'wait', output: review ? x.rTurn1 : x.bTurn1 }],
      ...lenses.map((key, i) => [i === 0 ? 200 : 350, { type: 'goldfish.start', id: `01-${key}`, key, title: key, attempt: 1 }]),
      ...ends,
      [1500, { type: 'lead.turn.start', turn: 2 }],
      [3000, { type: 'lead.turn.end', turn: 2, ms: 3000, end: 'gate', output: review ? x.rTurn2 : x.bTurn2 }],
      [100, { type: 'deliverable', path: deliverable, turn: 2 }],
      [100, { type: 'gate', gate: { question: review ? x.rGate : x.bGate, options: review ? x.rOptions : x.bOptions } }],
      { waitAnswer: true },
      [300, { type: 'lead.turn.start', turn: 3 }],
      [2500, { type: 'lead.turn.end', turn: 3, ms: 2500, end: 'done', output: review ? x.rTurn3 : x.bTurn3 }],
      [200, { type: 'run.end', status: 'done', turns: 3 }],
    ];
    return {
      reset: { type: 'reset', action: review ? x.review : x.brainstorm, workflow, model: x.model, project: x.project },
      steps,
      files,
    };
  }

  window.EGMDemo = { demo, names: ['brainstorm', 'review'] };
}());
