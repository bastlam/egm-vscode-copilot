// EGM Office interface strings in English, French, Spanish and German. Shared by the extension
// (require) and the panel (window.EGMI18n). The language is set by egmOffice.uiLanguage.
(function (root) {
  'use strict';

  const LANGUAGES = ['en', 'fr', 'es', 'de'];
  const LOCALES = { en: 'en-GB', fr: 'fr-FR', es: 'es-ES', de: 'de-DE' };

  const STRINGS = {
    en: {
      // Actions
      'action.egm-brainstorm.label': 'Brainstorm',
      'action.egm-brainstorm.detail': 'Explore an idea with 7 goldfish',
      'action.egm-brainstorm.prompt': 'Idea or concept to explore',
      'action.egm-draft.label': 'Draft',
      'action.egm-draft.detail': 'Write the specification from the brief',
      'action.egm-draft.prompt': 'Instructions (optional)',
      'action.egm-review.label': 'Review',
      'action.egm-review.detail': 'Goldfish review of a document (stages 5 to 9)',
      'action.egm-review.prompt': 'Document to review',
      'action.egm-review-loop.label': 'Review loop',
      'action.egm-review-loop.detail': 'Review and fix in a loop',
      'action.egm-review-loop.prompt': 'Document to review',
      'action.egm-resolve.label': 'Resolve',
      'action.egm-resolve.detail': 'Handle the findings of a report',
      'action.egm-resolve.prompt': 'Report and document concerned',
      'action.egm-lite.label': 'EGM Lite',
      'action.egm-lite.detail': 'Quick protocol for small iterations',
      'action.egm-lite.prompt': 'Change to handle',
      'action.egm-drift-report.label': 'Drift report',
      'action.egm-drift-report.detail': 'Gaps between the specification and the code',
      'action.egm-drift-report.prompt': 'Specification to compare',
      'action.chat': 'Goldfish from Copilot Chat',

      // Extension: notifications
      'ext.noFolder': 'EGM Office: no folder is open. Open the project folder?',
      'ext.openFolder': 'Open a folder…',
      'ext.openFolderLabel': 'Open this project',
      'ext.notInstalledOffer': 'EGM Office: EGM is installed neither for {folder} nor for your user. Install it now, from the latest release?',
      'ext.installProject': 'For this project',
      'ext.installUser': 'For all my projects',
      'ext.installTerminal': 'EGM Office: install EGM',
      'ext.installed': 'EGM Office: EGM is installed.',
      'ext.alreadyInstalled': 'EGM Office: EGM is already installed for this project.',
      'ext.egmUpdateOffer': 'EGM Office: EGM {version} is installed {where}; EGM Office is at {office}. Update EGM?',
      'ext.egmUpdateProject': 'in this project',
      'ext.egmUpdateUser': 'for your user',
      'ext.egmUpdate': 'Update',
      'ext.egmUpdateLater': 'Later',
      'ext.egmUpdateSkip': 'Don’t ask again for this version',
      'ext.egmUpdateBusy': 'EGM Office: an action is running. EGM will be offered for update again once it is over.',
      'ext.egmUpdateTerminal': 'EGM Office: update EGM',
      'ext.egmUpdated': 'EGM Office: EGM is updated to {version}.',
      'ext.installedStart': 'Start an action',
      'ext.updateAvailable': 'EGM Office {version} is available (installed: {current}).',
      'ext.updateInstall': 'Update',
      'ext.updateNotes': 'Release notes',
      'ext.updateSkip': 'Skip this version',
      'ext.updateDownloading': 'EGM Office: downloading and checking version {version}…',
      'ext.updated': 'EGM Office {version} is installed. Reload the window to use it.',
      'ext.updatedBusy': 'EGM Office {version} is installed. Reload the window to use it (this stops the running action; it can be resumed).',
      'ext.updateReload': 'Reload the window',
      'ext.upToDate': 'EGM Office {version} is up to date.',
      'ext.updateFailed': 'EGM Office: the update failed ({error}).',
      'ext.pickProject': 'Project to work on',
      'ext.claudeMissing': 'EGM Office: Claude Code was not found. Install Claude Code (the `claude` command) or the “Claude Code for VS Code” extension, or set the executable in the “egmOffice.claudePath” setting; otherwise switch “egmOffice.engine” back to Copilot.',
      'ext.busyStart': 'EGM Office: an action is still running, the office shows it. Stop it before starting another one.',
      'ext.busyResume': 'EGM Office: an action is still running, the office shows it. Stop it before resuming another one.',
      'ext.noRuns': 'EGM Office: no action to resume in this project.',
      'ext.engineError': 'EGM Office: the engine could not be loaded (VS Code 1.100+ with Node 22.18+ required): {error}',
      'ext.ended': 'EGM Office: action {label} {status}.',
      'ext.canResume': ' It can be resumed.',
      'ext.noQuestion': 'EGM Office: no question is waiting.',
      'ext.answerTitle': 'EGM Office: answer to the elephant',
      'ext.truncated': '[… report truncated]',
      'ext.statusTooltip': 'Open the EGM Office and start an action (brainstorm, review…) — engine: {engine}',

      // Extension: models and language
      'role.lead': 'the elephant',
      'role.goldfish': 'the goldfish',
      'model.sameAsLead': 'Same as the elephant',
      'model.sameAsLeadDesc': 'same model ({model})',
      'model.typedBefore': 'Model typed earlier',
      'model.lastChoice': 'last choice',
      'model.other': 'Other…',
      'model.placeholder': 'auto or a specific model',
      'model.claudeAuto': 'Claude Code’s default model (no --model)',
      'model.claudeOpus': 'Claude Opus, latest version',
      'model.claudeSonnet': 'Claude Sonnet, latest version',
      'model.claudeHaiku': 'Claude Haiku, latest version (fast, economical)',
      'model.claudeOtherDesc': 'Type an alias or a full Claude model name',
      'model.claudeTitle': 'EGM Office: Claude Code model for {role}',
      'model.claudeInputTitle': 'Claude Code model (--model) for {role}',
      'model.claudeInputPlaceholder': 'alias (opus, sonnet, haiku) or full model name',
      'ext.codexMissing': 'EGM Office: Codex CLI was not found. Install it (npm install -g @openai/codex), sign in or configure a local model, or set the executable in the “egmOffice.codexPath” setting; otherwise switch “egmOffice.engine” back to Copilot.',
      'ext.engineMissing': 'EGM Office: {engine} was not found, so actions cannot start with this engine. Install it now? (command: {command})',
      'ext.engineInstall': 'Install',
      'ext.engineDocs': 'Documentation',
      'ext.engineBack': 'Back to Copilot CLI',
      'ext.engineSignIn': 'EGM Office: once {engine} is installed, sign in from a terminal ({signIn}); the next action uses it. If VS Code does not find it, restart VS Code.',
      'model.codexAuto': 'The model of your Codex configuration (~/.codex/config.toml, no -m)',
      'model.codexOtherDesc': 'Type a model name, as Codex knows it',
      'model.codexTitle': 'EGM Office: Codex model for {role}',
      'model.codexInputTitle': 'Codex model (-m) for {role}',
      'model.codexInputPlaceholder': 'model name (e.g. gpt-5.5, or openai/gpt-oss-20b with a local provider)',
      'tool.costCodex': 'one Codex call per reviewer',
      'model.copilotAuto': 'Copilot picks the model',
      'model.copilotOtherDesc': 'Type a Copilot CLI model id',
      'model.copilotTitle': 'EGM Office: Copilot model for {role}',
      'model.copilotInputTitle': 'Copilot CLI model id for {role}',
      'model.copilotInputPlaceholder': 'e.g. claude-sonnet-5.5',
      'lang.title': 'EGM Office: language of this action',
      'lang.placeholder': 'Exchanges, approvals, deliverables and goldfish instructions (setting “egmOffice.language” to stop asking)',
      'lang.lastChoice': 'last choice',
      'lang.otherTitle': 'Language (in English, e.g. Dutch)',

      // Extension: action, file and run pickers
      'start.title': 'EGM Office: action to start',
      'start.placeholder': 'Brainstorm, review…',
      'file.openInEditor': 'open in the editor · ',
      'file.modified': 'modified {date}',
      'file.goldfishDetail': 'raw reviewer report · {date} · {path}',
      'pick.other': 'Type something else…',
      'pick.otherDesc': 'a path, several files or an instruction',
      'pick.placeholder': '{prompt}: pick a file, or type a path or an instruction then Enter',
      'pick.placeholderEmpty': '{prompt}: no file found, type a path or an instruction then Enter',
      'pick.use': 'Use “{text}”',
      'pick.useDesc': 'as typed',
      'resolve.projectReports': 'Review reports of the project',
      'resolve.goldfishReports': 'Goldfish reports (latest EGM Office runs)',
      'resolve.reportTitle': '{title} — report (1/2)',
      'resolve.reportPrompt': 'Findings report to resolve',
      'resolve.none': 'Let the elephant find it',
      'resolve.noneDesc': 'from the report',
      'resolve.docTitle': '{title} — document concerned (2/2)',
      'resolve.docPrompt': 'Document to fix',
      'draft.sourceTitle': '{title} — document to start from',
      'draft.sourcePrompt': 'Brief, RFC or design the specification starts from',
      'draft.auto': 'Automatic',
      'draft.autoNone': 'no concepts_brief.md nor discussion_summary.md: the elephant will ask',
      'draft.instructionsFrom': 'Instructions (optional) — from {source}',
      'resume.title': 'EGM Office: action to resume',
      'resume.placeholder': 'Most recent first',
      'resume.messageTitle': 'EGM Office: message for the elephant',
      'resume.messagePrompt': 'Optional: what changed since the pause (the lead re-reads the document and resumes the current stage).',
      'resume.messagePlaceholder': 'E.g.: the document changes are done, resume the review.',
      'turns_one': '{n} turn',
      'turns_other': '{n} turns',

      // Extension: #egmGoldfish and chat tools
      'tool.costClaude': 'one Claude Code call per reviewer',
      'tool.costCopilot': 'one Copilot request per reviewer',
      'help.costCopilot': 'one Copilot request per message',
      'help.costClaude': 'one Claude Code call per message',
      'help.costCodex': 'one Codex call per message',
      'help.noQuestion': 'Willy only helps while the Elephant waits for an answer.',
      'help.engineError': 'The EGM Office engine could not be loaded.',
      'tool.goldfishAtWork': 'EGM Office: {count} goldfish at work…',
      'tool.goldfishTitle': 'EGM Office: start goldfish',
      'tool.goldfishMessage_one': '{count} Goldfish reviewer, in a fresh read-only {engine} process (model `{model}`, {cost}). It will appear in the EGM Office.',
      'tool.goldfishMessage_other': '{count} Goldfish reviewers, each in a fresh read-only {engine} process (model `{model}`, {cost}). They will appear in the EGM Office.',
      'tool.startRunning': 'EGM Office: {workflow} running…',
      'tool.startTitle': 'EGM Office: start an action',
      'tool.startMessage': 'Start `{workflow}` in the EGM Office{target}. The elephant’s model and the goldfish’s are asked next; each goldfish uses one request.',
      'tool.startTarget': ' on `{args}`',
      'tool.resumeRunning': 'EGM Office: resuming an action…',
      'tool.resumeTitle': 'EGM Office: resume an action',
      'tool.resumeMessage': 'Pick the paused, stopped or interrupted action to resume; the elephant continues on the same session.',
      'tool.answerRunning': 'EGM Office: answer passed to the elephant ({answer})…',
      'tool.statusRunning': 'EGM Office: following the action…',
      'tool.stopRunning': 'EGM Office: stopping the action…',
      'tool.stopTitle': 'EGM Office: stop the action',
      'tool.stopMessage': 'The elephant and the goldfish at work are stopped; reports already written stay.',

      // Run states (notifications, resume list, panel)
      'status.done': 'finished',
      'status.failed': 'failed',
      'status.stopped': 'stopped',
      'status.max-turns': 'interrupted (too many turns)',
      'status.running': 'interrupted (VS Code closed)',
      'status.paused': 'paused',
      'models.one': 'model {model}',
      'models.both': 'elephant {lead} · goldfish {goldfish}',

      // Panel
      'lens.zoom_out': 'Big picture',
      'lens.inventive_catalyst': 'Inventive catalyst',
      'lens.comprehension': 'Comprehension',
      'lens.design_critic': 'Design critic',
      'lens.structural': 'Structure',
      'lens.style': 'Style',
      'lens.implementation_readiness': 'Implementation readiness',
      'lens.codebase_details': 'Codebase details',
      'stage.brainstorm': 'Brainstorm',
      'stage.5': 'Stage 5 — Initial big picture',
      'stage.6': 'Stage 6 — Comprehension test',
      'stage.7': 'Stage 7 — Critical review',
      'stage.8': 'Stage 8 — Final big picture',
      'stage.9': 'Stage 9 — Implementation readiness',
      'sev.blocker_one': '{n} blocker',
      'sev.blocker_other': '{n} blockers',
      'sev.major_one': '{n} major',
      'sev.major_other': '{n} majors',
      'sev.nit_one': '{n} nit',
      'sev.nit_other': '{n} nits',
      'p.noFindings': 'no classified finding',
      'p.openInEditor': 'Open in the editor',
      'p.openInEditorFile': 'Open in the editor: {path}',
      'p.openReport': 'Open the report',
      'p.readReport': 'Read the report: {name}',
      'p.readDeliverable': 'Read the deliverable: {name}',
      'p.readSource': 'Read the document the action starts from: {name}',
      'p.source': 'start',
      'p.sourceHeading': 'Start document — {title}',
      'p.file': 'file',
      'p.wave': 'wave {n}',
      'p.helperYou': 'You',
      'p.helperDunce': 'Willy',
      'p.helperUse': 'Use in my answer',
      'p.helperStopped': 'Stopped.',
      'p.helperError': 'Willy could not answer: {error}',
      'p.helperLogged_one': 'Help from Willy: {n} exchange',
      'p.helperLogged_other': 'Help from Willy: {n} exchanges',
      'p.helperFolded_one': '{n} exchange · {last}',
      'p.helperFolded_other': '{n} exchanges · {last}',
      'p.helperFoldedEmpty': 'Ask Willy a question',
      'p.helperThinking': 'Willy is thinking…',
      'p.gateFolded_one': '{question} ({n} option)',
      'p.gateFolded_other': '{question} ({n} options)',
      'p.dunceHelping': 'Willy is helping you: click to show the help',
      'p.previousWave': 'earlier wave',
      'p.earlierReports': 'Earlier reports ({n})',
      'p.yourAnswer': 'Your answer: {text}',
      'p.yourChatAnswer': 'Your answer (chat): {text}',
      'p.chatQuestion': 'Question from the elephant asked in Copilot Chat.',
      'p.answerHere': 'answer here',
      'p.showQuestion': 'Show the question in the office',
      'p.state.idle': 'idle',
      'p.now.idle': 'Resting',
      'p.now.thinking': 'The Elephant is thinking',
      'p.now.question': 'The Elephant asks you a question',
      'p.now.helping': 'Willy is helping you',
      'p.now.goldfish': 'The Goldfish are working',
      'p.now.done': 'Done',
      'p.now.stopped': 'Stopped',
      'p.now.error': 'Something went wrong',
      'p.state.starting': 'starting',
      'p.state.working': 'working',
      'p.state.waiting': 'waiting for your answer',
      'p.state.chatQuestion': 'question asked in the chat',
      'p.state.stopping': 'stopping…',
      'p.state.goldfishWorking': 'goldfish at work',
      'p.state.sentToChat': 'reports sent to the chat',
      'p.state.tooManyTurns': 'too many turns',
      'p.resumedAction': 'Action resumed.',
      'p.launched': 'Action started ({models}).',
      'p.resumedSession': 'Resumed on the same session ({models}).',
      'p.interrupted': 'Action interrupted ({status}).',
      'p.thinking': 'The elephant is thinking (turn {turn})…',
      'p.turnDone': 'Turn {turn} done in {time}',
      'p.newAttempt': 'retrying…',
      'p.atWork': 'at work…',
      'p.finishedIn': 'done in {time}',
      'p.failed': 'failed',
      'p.failure': '{lens}: failed (attempt {attempt}{cause}){next}',
      'p.timeout': 'timed out',
      'p.modelBusy': 'model busy',
      'p.retrying': ', retry started',
      'p.leadError': 'Lead error',
      'p.newSession': "The lead's earlier session no longer exists (deleted?): it continues in a new session, from the run history and the project's files.",
      'p.unknown': 'unknown',
      'p.actionEnd': 'Action {state} ({turns}){resume}.',
      'p.resumeHint': ': Resume to continue',
      'p.chatStart': 'Copilot Chat (the elephant) asks for {count} goldfish ({engine}model {model}).',
      'p.chatEnd': '{completed} of {total} goldfish returned their report; the rest happens in Copilot Chat.',
      'p.turn': 'turn {n}',
      'p.deliverableWritten': 'Deliverable written: {path}',
      'p.read': 'read',
      'p.readHere': 'Read here',
      'p.deliverableHeading': 'Deliverable — {title}',
      'p.findingsHeading': '{lens} — findings',
      'p.loading': 'Loading…',
      'p.notFound': 'Report not found (moved or deleted?).',
      'p.dunce': 'Willy',
      'p.resumeSeparator': '— Resumed —',
      'p.language': 'language {language}',

      // Panel page
      'html.noAction': 'No action running: click “Start an action”, or ask the egm agent of Copilot Chat for a review (#egmGoldfish tool).',
      'html.start': 'Start an action',
      'html.resume': 'Resume',
      'html.resumeTitle': 'Resume a paused, stopped or interrupted action',
      'p.addComment': 'Comment',
      'p.addCommentTitle': 'Add a comment for the elephant under the selected lines (<!-- --> in the file)',
      'p.commentPlaceholder': 'Your comment for the elephant…',
      'p.commentSave': 'Save',
      'p.commentSaving': 'Saving…',
      'p.commentCancel': 'Cancel',
      'p.commentEdit': 'Edit',
      'p.commentDelete': 'Delete',
      'p.commentDeleteConfirm': 'Delete?',
      'p.comment.changed': 'The file changed since it was shown: here it is again, please try once more.',
      'p.comment.missing': 'The file could not be written (it is outside the project, or no longer exists).',
      'p.comment.notLead': 'Comments go in the elephant’s own documents only.',
      'html.freeAnswer': 'Or answer freely: a precision (sent with the option you click), another choice…',
      'html.answerInComments': 'My answer is in comments',
      'html.answerInCommentsTitle': 'Tell the elephant that you answered with <!-- --> comments in the document',
      'html.roomyOn': 'More room',
      'html.roomyOnTitle': 'Fold the Elephant, Goldfish and Journal blocks to give the question more room',
      'html.roomyOff': 'Show the blocks',
      'html.roomyOffTitle': 'Unfold the Elephant, Goldfish and Journal blocks',
      'p.answerInComments': 'I answered with <!-- --> comments in {file}: read them and take them into account.',
      'p.theDocument': 'the document',
      'theme.title': 'EGM Office: office theme',
      'engine.title': 'EGM Office: engine',
      'engine.placeholder': 'The CLI that runs the elephant and the goldfish, for the next actions',
      'engine.current': 'current',
      'engine.found': 'installed',
      'engine.missing': 'not found',
      'engine.copilot': 'The default. Uses your GitHub Copilot subscription.',
      'engine.claude': 'Uses your Claude subscription or an Anthropic API key.',
      'engine.codex': 'Uses your ChatGPT account, or a local model (LM Studio, Ollama).',
      'theme.placeholder': 'The room of the office, applied at once',
      'theme.current': 'current',
      'theme.randomDetail': 'A room drawn at random each time the office opens; picking it again draws another one',
      'theme.noneDetail': 'No room: an icon tells what is going on',
      'theme.random': 'Random',
      'theme.classic': 'Classic office',
      'theme.forest': 'Forest',
      'theme.space': 'Spaceship',
      'theme.fantasy': 'Medieval fantasy',
      'theme.fair': 'Funfair',
      'theme.ocean': 'Under the sea',
      'theme.pirate': 'Pirate ship',
      'theme.none': 'No theme',
      'demo.title': 'EGM Office demo',
      'demo.placeholder': 'A simulated action, played in the panel',
      'demo.brainstorm': 'Demo brainstorm',
      'demo.review': 'Demo review',
      'demo.noToken': 'no model, no token',
      'demo.separator': 'Demo: no model, no token',
      'demo.brainstormDetail': 'Seven goldfish, a brief, a question to answer: played in the panel',
      'demo.reviewDetail': 'Step 7 with three goldfish, their reports, a question to answer: played in the panel',
      'ext.busyDemo': 'EGM Office: an action is running; the demo can start once it is over.',
      'html.stop': 'Stop',
      'html.help': 'Help',
      'html.helpTitle': 'Commands, characters, lights and settings',
      'html.office': 'The office',
      'html.sceneLabel': 'Animated office: the elephant and the goldfish',
      'html.elephantAsks': 'The elephant asks you',
      'html.yourAnswer': 'Your answer',
      'html.answer': 'Answer',
      'html.askHelp': 'Ask for help',
      'html.askHelpTitle': 'Ask Willy for help to answer the elephant; your answer stays yours to send',
      'html.helperTitle': 'Willy helps you',
      'html.helperModel': 'Model',
      'html.helperPlaceholder': 'Your question to Willy (Ctrl+Enter to send)',
      'html.helperSend': 'Send',
      'html.helperClose': 'Close the help',
      'html.helperResume': 'Resume the previous conversation',
      'html.helperResumeTitle': 'Continue the help given for the previous question (the document and the reports may have changed since)',
      'html.helperFresh': 'Start a new conversation instead',
      'html.helperFreshTitle': 'Do not resume: this question gets a new conversation',
      'html.askStart': 'Start',
      'html.askHint': 'Enter goes to a new line; Ctrl+Enter starts the action.',
      'html.findings': 'Findings',
      'html.close': 'Close',
      'html.closeFindings': 'Close the findings',
      'html.closeHelp': 'Close the help',
      'html.elephant': 'Elephant',
      'html.noElephantFile': 'No file from the elephant.',
      'html.noGoldfish': 'No goldfish at work.',
      'html.earlier': 'Earlier reports',
      'html.journal': 'Journal',
      'html.helpBody': `
      <h3>Start an action</h3>
      <ul>
        <li><strong>From this office</strong>: “Start an action”, then the action, the elephant’s model, the goldfish’s (Copilot, Claude or Codex, depending on the engine), the language, then the arguments: a brainstorm’s idea, a draft’s instructions or the change for EGM Lite are typed here in the office, on several lines (<kbd>Ctrl</kbd>+<kbd>Enter</kbd> to start). Review and drift report list the project’s Markdown files; Resolve lists the reports to resolve. Draft first offers the document to start from (brief, RFC, design; “Automatic”: <code>concepts_brief.md</code>, else <code>discussion_summary.md</code>), then its instructions; that document shows in the Elephant block, marked “start” and read-only.</li>
        <li><strong>From the command palette</strong> (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>): <code>EGM Office: Start an EGM action</code>, <code>Resume an EGM action</code>, <code>Stop the current action</code>, <code>Open the office</code>, <code>Change the office theme</code>, <code>Change the engine</code>, <code>Initialize a project</code>, <code>Demo (no model, no token)</code> (a brainstorm or a review played without any model, to discover the office), <code>Check for updates</code>. “EGM Office” button in the status bar.</li>
        <li><strong>From Copilot Chat, with the <code>/egm-office</code> skill</strong>: the action runs here and the chat follows it (stages, findings, the elephant’s questions).</li>
        <li><strong>From Copilot Chat, with the <code>egm</code> agent</strong> (classic mode, installed with <code>--with-office</code>): the agent stays the elephant in the chat and hands its goldfish to this office through the <code>#egmGoldfish</code> tool.</li>
      </ul>

      <h3>The <code>/egm-office</code> skill</h3>
      <p class="muted">With <code>--with-office</code>, the <code>egm-office</code> skill drives this office through the <code>egmOffice_start</code>, <code>egmOffice_resume</code>, <code>egmOffice_answer</code>, <code>egmOffice_status</code> and <code>egmOffice_stop</code> tools: the agent asks you the elephant’s questions in the chat and passes your answers on. These questions are not shown in the office: the journal says “Question from the elephant asked in Copilot Chat”, with an “answer here” link as a fallback.</p>
      <table>
        <tr><td><code>/egm-office review &lt;document.md&gt;</code></td><td>Goldfish review of a document (stages 5 to 9)</td></tr>
        <tr><td><code>/egm-office brainstorm &lt;idea&gt;</code></td><td>Explore an idea with 7 goldfish</td></tr>
        <tr><td><code>/egm-office draft</code>, <code>review-loop</code>, <code>resolve</code>, <code>lite</code>, <code>drift-report</code></td><td>Other EGM workflows, with their arguments</td></tr>
        <tr><td><code>/egm-office resume [message]</code></td><td>Resume a paused, stopped or interrupted action (the action is picked in VS Code; the message goes to the elephant)</td></tr>
      </table>
      <p class="muted">If the tools are missing, tick the EGM Office group in the chat’s tool list.</p>

      <h3>Chat commands with the <code>egm</code> agent (classic mode)</h3>
      <p class="muted">In Copilot Chat, pick the <strong>egm</strong> agent then type a command followed by its arguments. The agent stays the elephant in the chat; its goldfish go through this office if EGM was installed with <code>--with-office</code>.</p>
      <table>
        <tr><td><code>/egm-brainstorm &lt;idea&gt;</code></td><td>Explore an idea, then review by 7 goldfish; writes <code>concepts_brief.md</code></td></tr>
        <tr><td><code>/egm-draft [instructions]</code></td><td>Write the specification from the brief</td></tr>
        <tr><td><code>/egm-review &lt;document.md&gt;</code></td><td>Goldfish review stage by stage (5 to 9)</td></tr>
        <tr><td><code>/egm-review-loop &lt;document.md&gt;</code></td><td>Review and fix in a loop</td></tr>
        <tr><td><code>/egm-resolve &lt;report&gt;</code></td><td>Sort and handle the findings of a report</td></tr>
        <tr><td><code>/egm-lite &lt;change&gt;</code></td><td>Quick five-step protocol</td></tr>
        <tr><td><code>/egm-drift-report &lt;specification&gt;</code></td><td>Gaps between the specification and the code</td></tr>
        <tr><td><code>/egm-bootstrap</code></td><td>Document the repository’s folders (one README per folder)</td></tr>
        <tr><td><code>#egmGoldfish</code></td><td>Tool that starts goldfish in this office (the agent uses it on its own; you can also mention it in a message)</td></tr>
      </table>
      <p class="muted">To choose the deliverables folder, add to the message: <code>EGM artifact directory: docs/designs</code>.</p>

      <h3>Who does what</h3>
      <ul>
        <li><strong>The elephant</strong> (top desk): the lead. It follows the official EGM workflow, writes the deliverables, sums up the reports and asks you the questions (“?” bubble). While the goldfish work, it gets up after a few seconds and strolls through the office, stopping behind a goldfish to look over its shoulder; it hurries back to its desk as soon as it has something to do (its turn, a question, the end of the action).</li>
        <li><strong>The goldfish</strong>: the reviewers, one desk and one colour per lens. Each arrives with a fresh context, read-only, reviews, shows its findings in a bubble then leaves an envelope on its desk (closed until the report is read). Only the latest wave’s envelopes stay on the desks. Click a goldfish or its desk, its bubble or its name in the list to read its findings full-panel (“Close” or <kbd>Esc</kbd> to go back); “file” in the list, or “Open in the editor”, opens the report. Reports of earlier waves are under “Earlier reports”, with their wave number. After VS Code is reopened, the last action is shown as it was left (paused, stopped…). The files the elephant wrote are in the “Elephant” card above.</li>
        <li><strong>The elephant’s deliverables</strong>: when the elephant writes a document (summary, report, brief…), an envelope appears on its desk. Click its desk, or “read” in the journal, to read it here; with several, the list at the top of the viewer switches between them.</li>
        <li><strong>Comments</strong>: in one of the elephant’s documents (not in the goldfish’s reports), select lines then “Comment” to leave the elephant a note under them (a <code>&lt;!-- --&gt;</code> comment written in the file). Comments in the file show in green, with “Edit” and “Delete”.</li>
        <li><strong>Willy</strong>, the character in the dunce cap: helps you answer the elephant’s questions (see below). Otherwise he takes the free chairs (at most 7 goldfish work at once, for 8 desks) and, like the others, dresses for the room’s theme.</li>
        <li><strong>Idle</strong>: with no action running, or a few seconds after an action ends or is stopped, the elephant and Willy fall asleep (“zzz”) and night falls on the office (dimmed room, lamps off, starry sky in the windows); day comes back with the next action.</li>
      </ul>
      <ul class="lenses" id="help-lenses"></ul>

      <h3>Lights and stages</h3>
      <ul>
        <li>Review: <span class="dot blue"></span> stages 5 and 8 (big picture), <span class="dot teal"></span> stage 6 (comprehension), <span class="dot red"></span> stage 7 (critical review), <span class="dot green"></span> stage 9 (implementation readiness).</li>
        <li>Brainstorm: <span class="dot violet"></span> violet. <span class="dot amber"></span> Amber pulse: the elephant waits for your answer. Warm light: action finished.</li>
      </ul>

      <h3>Approvals, pause and resume</h3>
      <ul>
        <li>The elephant’s questions show to the right of the office (of the icon without a theme; below when the panel is narrow). EGM approvals show as buttons (default option in blue), with a text box under them for a free answer: a detail sent with the option clicked, or another choice (<kbd>Ctrl</kbd>+<kbd>Enter</kbd> to answer). “My answer is in comments” (once the elephant has written a document) tells it you answered with <code>&lt;!-- --&gt;</code> comments in that document. The enlarge icon at the top right of the question (with a theme) folds the Elephant, Goldfish and Journal blocks so the question gets the panel’s height, office still in view; the reduce icon or a click on a block’s title unfolds them. The choice is kept for the next questions. “Ask for help” folds the question and opens a conversation with Willy, who stands up: pick his model, ask your question, then “Use in my answer” copies his reply into your answer, which you still send yourself. Willy reads the project but writes nothing, with the action’s engine; each message costs one request. Each question starts a new conversation; “Resume the previous conversation” continues the last one. Conversations are kept in the action’s <code>help/</code> folder, linked from the journal. Without a theme, the icon shows Willy while he helps.</li>
        <li>“Stop” stops the elephant and the goldfish; reports already written stay.</li>
        <li>“Resume” restarts a paused, stopped or interrupted action on the same elephant session, with an optional message (“the changes are done”); the earlier journal is shown again. An action stopped on a question of the elephant, with no document changed since, shows that question again at once: your answer goes to the elephant as if nothing had stopped, with no extra request. Comments added to the elephant’s documents meanwhile do not count as a change. An action stopped while the elephant was working on your answer resumes its turn and gives it that answer again.</li>
      </ul>

      <h3>Settings and files</h3>
      <ul>
        <li><code>egmOffice.uiLanguage</code>: language of this interface (English, French, Spanish, German, or VS Code’s).</li>
        <li><code>egmOffice.engine</code>: engine of the elephant and the goldfish, GitHub Copilot CLI (default), Claude Code (<code>egmOffice.claudePath</code>; without <code>claude</code> on the PATH, the binary of the Claude Code for VS Code extension) or Codex CLI (<code>egmOffice.codexPath</code>; OpenAI or a local model set in <code>~/.codex/config.toml</code>). A resumed action keeps its engine.</li>
        <li><code>egmOffice.theme</code>: look of the office (classic office, forest, spaceship, medieval fantasy, funfair, under the sea, pirate ship), the characters in costume to match and the reports left on the desks too (an envelope in the classic office, a folded leaf, a data pad, a sealed scroll, an ice cream, a pearl clam, a tankard of beer); <strong>Random</strong> (default) picks one of these rooms each time the panel opens; or <strong>No theme</strong>: no room, an icon tells what is going on, framed in the stage’s colour, the questions on its right and the journal over the bottom half (click a name in the lists to read its report).</li>
        <li><code>egmOffice.checkUpdates</code>: once a day, looks for a newer EGM Office in the latest release and offers to install it (<code>EGM Office: Check for updates</code> to look now). It does not update EGM itself: when EGM installed for the project or the user is older than EGM Office, EGM Office offers, on opening the project and before an action, to rerun its installer (<em>Update</em>, <em>Later</em> or <em>Don’t ask again for this version</em>).</li>
        <li><code>egmOffice.language</code> (language of the exchanges and deliverables, or “Ask for each action”), <code>egmOffice.maxParallel</code>, <code>egmOffice.goldfishModel</code> (goldfish started by <code>#egmGoldfish</code>), <code>egmOffice.copilotPath</code>, <code>egmOffice.fontSize</code> (text size of the office, 9 to 24 px; the animation keeps its size).</li>
        <li>EGM deliverables: in the project, as in classic mode. Working files (requests, goldfish answers, journal): <code>.egm-office/</code>, to ignore in git.</li>
        <li>Each goldfish uses one model request (Copilot, Claude Code or Codex): 7 for a brainstorm, about ten for a full review. The demo uses none.</li>
      </ul>`,
    },

    fr: {
      'action.egm-brainstorm.label': 'Brainstorm',
      'action.egm-brainstorm.detail': 'Explorer une idée avec 7 goldfish',
      'action.egm-brainstorm.prompt': 'Idée ou concept à explorer',
      'action.egm-draft.label': 'Rédaction',
      'action.egm-draft.detail': 'Rédiger la spécification à partir du brief',
      'action.egm-draft.prompt': 'Consignes (facultatif)',
      'action.egm-review.label': 'Revue',
      'action.egm-review.detail': 'Revue Goldfish d’un document (étapes 5 à 9)',
      'action.egm-review.prompt': 'Document à relire',
      'action.egm-review-loop.label': 'Boucle de revue',
      'action.egm-review-loop.detail': 'Revue et corrections en boucle',
      'action.egm-review-loop.prompt': 'Document à relire',
      'action.egm-resolve.label': 'Résolution',
      'action.egm-resolve.detail': 'Traiter les constats d’un rapport',
      'action.egm-resolve.prompt': 'Rapport et document concernés',
      'action.egm-lite.label': 'EGM Lite',
      'action.egm-lite.detail': 'Protocole rapide pour petites itérations',
      'action.egm-lite.prompt': 'Changement à traiter',
      'action.egm-drift-report.label': 'Rapport de dérive',
      'action.egm-drift-report.detail': 'Écarts entre la spécification et le code',
      'action.egm-drift-report.prompt': 'Spécification à comparer',
      'action.chat': 'Goldfish du chat Copilot',

      'ext.noFolder': 'EGM Office : aucun dossier n’est ouvert. Ouvrir le dossier du projet ?',
      'ext.openFolder': 'Ouvrir un dossier…',
      'ext.openFolderLabel': 'Ouvrir ce projet',
      'ext.notInstalledOffer': 'EGM Office : EGM n’est installé ni pour {folder} ni pour votre utilisateur. L’installer maintenant, depuis la dernière release ?',
      'ext.installProject': 'Pour ce projet',
      'ext.installUser': 'Pour tous mes projets',
      'ext.installTerminal': 'EGM Office : installer EGM',
      'ext.installed': 'EGM Office : EGM est installé.',
      'ext.alreadyInstalled': 'EGM Office : EGM est déjà installé pour ce projet.',
      'ext.egmUpdateOffer': 'EGM Office : EGM {version} est installé {where} ; EGM Office est en {office}. Mettre à jour EGM ?',
      'ext.egmUpdateProject': 'dans ce projet',
      'ext.egmUpdateUser': 'pour votre utilisateur',
      'ext.egmUpdate': 'Mettre à jour',
      'ext.egmUpdateLater': 'Plus tard',
      'ext.egmUpdateSkip': 'Ne plus demander pour cette version',
      'ext.egmUpdateBusy': 'EGM Office : une action est en cours. La mise à jour d’EGM sera reproposée une fois l’action terminée.',
      'ext.egmUpdateTerminal': 'EGM Office : mettre à jour EGM',
      'ext.egmUpdated': 'EGM Office : EGM est mis à jour en {version}.',
      'ext.installedStart': 'Lancer une action',
      'ext.updateAvailable': 'EGM Office {version} est disponible (installé : {current}).',
      'ext.updateInstall': 'Mettre à jour',
      'ext.updateNotes': 'Notes de version',
      'ext.updateSkip': 'Ignorer cette version',
      'ext.updateDownloading': 'EGM Office : téléchargement et vérification de la version {version}…',
      'ext.updated': 'EGM Office {version} est installé. Rechargez la fenêtre pour l’utiliser.',
      'ext.updatedBusy': 'EGM Office {version} est installé. Rechargez la fenêtre pour l’utiliser (cela arrête l’action en cours ; elle pourra être reprise).',
      'ext.updateReload': 'Recharger la fenêtre',
      'ext.upToDate': 'EGM Office {version} est à jour.',
      'ext.updateFailed': 'EGM Office : la mise à jour a échoué ({error}).',
      'ext.pickProject': 'Projet sur lequel travailler',
      'ext.claudeMissing': 'EGM Office : Claude Code est introuvable. Installez Claude Code (commande `claude`) ou l’extension « Claude Code for VS Code », ou indiquez l’exécutable dans le réglage « egmOffice.claudePath » ; sinon repassez « egmOffice.engine » sur Copilot.',
      'ext.busyStart': 'EGM Office : une action est toujours en cours, le bureau l’affiche. Arrêtez-la avant d’en lancer une autre.',
      'ext.busyResume': 'EGM Office : une action est toujours en cours, le bureau l’affiche. Arrêtez-la avant d’en reprendre une autre.',
      'ext.noRuns': 'EGM Office : aucune action à reprendre dans ce projet.',
      'ext.engineError': 'EGM Office : le moteur n’a pas pu être chargé (VS Code 1.100+ avec Node 22.18+ requis) : {error}',
      'ext.ended': 'EGM Office : action {label} {status}.',
      'ext.canResume': ' Elle peut être reprise.',
      'ext.noQuestion': 'EGM Office : aucune question en attente.',
      'ext.answerTitle': 'EGM Office : réponse à l’éléphant',
      'ext.truncated': '[… rapport tronqué]',
      'ext.statusTooltip': 'Ouvrir le bureau EGM Office et lancer une action (brainstorm, revue…) — moteur : {engine}',

      'role.lead': 'l’éléphant',
      'role.goldfish': 'les goldfish',
      'model.sameAsLead': 'Comme l’éléphant',
      'model.sameAsLeadDesc': 'même modèle ({model})',
      'model.typedBefore': 'Modèle saisi précédemment',
      'model.lastChoice': 'dernier choix',
      'model.other': 'Autre…',
      'model.placeholder': 'auto ou un modèle précis',
      'model.claudeAuto': 'Modèle par défaut de Claude Code (aucun --model)',
      'model.claudeOpus': 'Claude Opus, dernière version',
      'model.claudeSonnet': 'Claude Sonnet, dernière version',
      'model.claudeHaiku': 'Claude Haiku, dernière version (rapide, économique)',
      'model.claudeOtherDesc': 'Saisir un alias ou un nom complet de modèle Claude',
      'model.claudeTitle': 'EGM Office : modèle Claude Code pour {role}',
      'model.claudeInputTitle': 'Modèle Claude Code (--model) pour {role}',
      'model.claudeInputPlaceholder': 'alias (opus, sonnet, haiku) ou nom complet du modèle',
      'ext.codexMissing': 'EGM Office : Codex CLI est introuvable. Installez-le (npm install -g @openai/codex), connectez-vous ou configurez un modèle local, ou indiquez l’exécutable dans le réglage « egmOffice.codexPath » ; sinon repassez « egmOffice.engine » sur Copilot.',
      'ext.engineMissing': 'EGM Office : {engine} est introuvable, les actions ne peuvent pas démarrer avec ce moteur. L’installer maintenant ? (commande : {command})',
      'ext.engineInstall': 'Installer',
      'ext.engineDocs': 'Documentation',
      'ext.engineBack': 'Revenir à Copilot CLI',
      'ext.engineSignIn': 'EGM Office : une fois {engine} installé, connectez-vous depuis un terminal ({signIn}) ; la prochaine action l’utilisera. Si VS Code ne le trouve pas, redémarrez VS Code.',
      'model.codexAuto': 'Le modèle de votre configuration Codex (~/.codex/config.toml, aucun -m)',
      'model.codexOtherDesc': 'Saisir un nom de modèle, tel que Codex le connaît',
      'model.codexTitle': 'EGM Office : modèle Codex pour {role}',
      'model.codexInputTitle': 'Modèle Codex (-m) pour {role}',
      'model.codexInputPlaceholder': 'nom du modèle (ex. gpt-5.5, ou openai/gpt-oss-20b avec un fournisseur local)',
      'tool.costCodex': 'un appel Codex par relecteur',
      'model.copilotAuto': 'Copilot choisit le modèle',
      'model.copilotOtherDesc': 'Saisir un identifiant de modèle Copilot CLI',
      'model.copilotTitle': 'EGM Office : modèle Copilot pour {role}',
      'model.copilotInputTitle': 'Identifiant du modèle Copilot CLI pour {role}',
      'model.copilotInputPlaceholder': 'ex. claude-sonnet-5.5',
      'lang.title': 'EGM Office : langue de cette action',
      'lang.placeholder': 'Échanges, validations, livrables et consignes des goldfish (réglage « egmOffice.language » pour ne plus demander)',
      'lang.lastChoice': 'dernier choix',
      'lang.otherTitle': 'Langue (en anglais, ex. Dutch)',

      'start.title': 'EGM Office : action à lancer',
      'start.placeholder': 'Brainstorm, revue…',
      'file.openInEditor': 'ouvert dans l’éditeur · ',
      'file.modified': 'modifié le {date}',
      'file.goldfishDetail': 'rapport brut du relecteur · {date} · {path}',
      'pick.other': 'Saisir autre chose…',
      'pick.otherDesc': 'un chemin, plusieurs fichiers ou une consigne',
      'pick.placeholder': '{prompt} : choisissez un fichier, ou tapez un chemin ou une consigne puis Entrée',
      'pick.placeholderEmpty': '{prompt} : aucun fichier trouvé, tapez un chemin ou une consigne puis Entrée',
      'pick.use': 'Utiliser « {text} »',
      'pick.useDesc': 'tel que saisi',
      'resolve.projectReports': 'Rapports de revue du projet',
      'resolve.goldfishReports': 'Rapports des goldfish (derniers runs EGM Office)',
      'resolve.reportTitle': '{title} — rapport (1/2)',
      'resolve.reportPrompt': 'Rapport de constats à résoudre',
      'resolve.none': 'Laisser l’éléphant le trouver',
      'resolve.noneDesc': 'd’après le rapport',
      'resolve.docTitle': '{title} — document concerné (2/2)',
      'resolve.docPrompt': 'Document à corriger',
      'draft.sourceTitle': '{title} — document de départ',
      'draft.sourcePrompt': 'Brief, RFC ou design dont part la spécification',
      'draft.auto': 'Automatique',
      'draft.autoNone': 'ni concepts_brief.md ni discussion_summary.md : l’éléphant demandera',
      'draft.instructionsFrom': 'Consignes (facultatif) — à partir de {source}',
      'resume.title': 'EGM Office : action à reprendre',
      'resume.placeholder': 'La plus récente en premier',
      'resume.messageTitle': 'EGM Office : message pour l’éléphant',
      'resume.messagePrompt': 'Facultatif : ce qui a changé depuis la pause (le lead relit le document et reprend l’étape en cours).',
      'resume.messagePlaceholder': 'Ex. : les modifications du document sont faites, reprends la revue.',
      'turns_one': '{n} tour',
      'turns_other': '{n} tours',

      'tool.costClaude': 'un appel Claude Code par relecteur',
      'tool.costCopilot': 'une requête Copilot par relecteur',
      'help.costCopilot': 'une requête Copilot par message',
      'help.costClaude': 'un appel Claude Code par message',
      'help.costCodex': 'un appel Codex par message',
      'help.noQuestion': 'Willy n’aide que pendant une question de l’éléphant.',
      'help.engineError': 'Le moteur d’EGM Office n’a pas pu être chargé.',
      'tool.goldfishAtWork': 'EGM Office : {count} goldfish au travail…',
      'tool.goldfishTitle': 'EGM Office : lancer des goldfish',
      'tool.goldfishMessage_one': '{count} relecteur Goldfish, dans un processus {engine} neuf, en lecture seule (modèle `{model}`, {cost}). Il apparaîtra dans le bureau EGM Office.',
      'tool.goldfishMessage_other': '{count} relecteurs Goldfish, chacun dans un processus {engine} neuf, en lecture seule (modèle `{model}`, {cost}). Ils apparaîtront dans le bureau EGM Office.',
      'tool.startRunning': 'EGM Office : {workflow} en cours…',
      'tool.startTitle': 'EGM Office : lancer une action',
      'tool.startMessage': 'Lancer `{workflow}` dans le bureau EGM Office{target}. Le modèle de l’éléphant et celui des goldfish sont demandés ensuite ; chaque goldfish consomme une requête.',
      'tool.startTarget': ' sur `{args}`',
      'tool.resumeRunning': 'EGM Office : reprise d’une action…',
      'tool.resumeTitle': 'EGM Office : reprendre une action',
      'tool.resumeMessage': 'Choisir l’action mise en pause, arrêtée ou interrompue à reprendre ; l’éléphant repart sur la même session.',
      'tool.answerRunning': 'EGM Office : réponse transmise à l’éléphant ({answer})…',
      'tool.statusRunning': 'EGM Office : suivi de l’action…',
      'tool.stopRunning': 'EGM Office : arrêt de l’action…',
      'tool.stopTitle': 'EGM Office : arrêter l’action',
      'tool.stopMessage': 'L’éléphant et les goldfish au travail sont arrêtés ; les rapports déjà écrits restent.',

      'status.done': 'terminée',
      'status.failed': 'en échec',
      'status.stopped': 'arrêtée',
      'status.max-turns': 'interrompue (trop de tours)',
      'status.running': 'interrompue (VS Code fermé)',
      'status.paused': 'en pause',
      'models.one': 'modèle {model}',
      'models.both': 'éléphant {lead} · goldfish {goldfish}',

      'lens.zoom_out': 'Vue d’ensemble',
      'lens.inventive_catalyst': 'Catalyseur inventif',
      'lens.comprehension': 'Compréhension',
      'lens.design_critic': 'Critique de conception',
      'lens.structural': 'Structure',
      'lens.style': 'Style',
      'lens.implementation_readiness': 'Prêt à implémenter',
      'lens.codebase_details': 'Détails du code',
      'stage.brainstorm': 'Brainstorm',
      'stage.5': 'Étape 5 — Vue d’ensemble initiale',
      'stage.6': 'Étape 6 — Test de compréhension',
      'stage.7': 'Étape 7 — Revue critique',
      'stage.8': 'Étape 8 — Vue d’ensemble finale',
      'stage.9': 'Étape 9 — Prêt à implémenter',
      'sev.blocker_one': '{n} bloquant',
      'sev.blocker_other': '{n} bloquants',
      'sev.major_one': '{n} majeur',
      'sev.major_other': '{n} majeurs',
      'sev.nit_one': '{n} mineur',
      'sev.nit_other': '{n} mineurs',
      'p.noFindings': 'aucun constat classé',
      'p.openInEditor': 'Ouvrir dans l’éditeur',
      'p.openInEditorFile': 'Ouvrir dans l’éditeur : {path}',
      'p.openReport': 'Ouvrir le rapport',
      'p.readReport': 'Lire le rapport : {name}',
      'p.readDeliverable': 'Lire le livrable : {name}',
      'p.readSource': 'Lire le document de départ : {name}',
      'p.source': 'départ',
      'p.sourceHeading': 'Document de départ — {title}',
      'p.file': 'fichier',
      'p.wave': 'vague {n}',
      'p.helperYou': 'Vous',
      'p.helperDunce': 'Willy',
      'p.helperUse': 'Utiliser dans ma réponse',
      'p.helperStopped': 'Arrêté.',
      'p.helperError': 'Willy n’a pas pu répondre : {error}',
      'p.helperLogged_one': 'Aide de Willy : {n} échange',
      'p.helperLogged_other': 'Aide de Willy : {n} échanges',
      'p.helperFolded_one': '{n} échange · {last}',
      'p.helperFolded_other': '{n} échanges · {last}',
      'p.helperFoldedEmpty': 'Poser une question à Willy',
      'p.helperThinking': 'Willy réfléchit…',
      'p.gateFolded_one': '{question} ({n} option)',
      'p.gateFolded_other': '{question} ({n} options)',
      'p.dunceHelping': 'Willy vous aide : cliquez pour afficher l’aide',
      'p.previousWave': 'vague précédente',
      'p.earlierReports': 'Rapports précédents ({n})',
      'p.yourAnswer': 'Votre réponse : {text}',
      'p.yourChatAnswer': 'Votre réponse (chat) : {text}',
      'p.chatQuestion': 'Question de l’éléphant posée dans le chat Copilot.',
      'p.answerHere': 'répondre ici',
      'p.showQuestion': 'Afficher la question dans le bureau',
      'p.state.idle': 'au repos',
      'p.now.idle': 'Au repos',
      'p.now.thinking': 'L’éléphant réfléchit',
      'p.now.question': 'L’éléphant vous pose une question',
      'p.now.helping': 'Willy vous aide',
      'p.now.goldfish': 'Les goldfish travaillent',
      'p.now.done': 'Terminé',
      'p.now.stopped': 'Arrêté',
      'p.now.error': 'Un problème est survenu',
      'p.state.starting': 'démarrage',
      'p.state.working': 'au travail',
      'p.state.waiting': 'attend votre réponse',
      'p.state.chatQuestion': 'question posée dans le chat',
      'p.state.stopping': 'arrêt…',
      'p.state.goldfishWorking': 'goldfish au travail',
      'p.state.sentToChat': 'rapports envoyés au chat',
      'p.state.tooManyTurns': 'trop de tours',
      'p.resumedAction': 'Reprise de l’action.',
      'p.launched': 'Action lancée ({models}).',
      'p.resumedSession': 'Reprise sur la même session ({models}).',
      'p.interrupted': 'Action interrompue ({status}).',
      'p.thinking': 'L’éléphant réfléchit (tour {turn})…',
      'p.turnDone': 'Tour {turn} terminé en {time}',
      'p.newAttempt': 'nouvel essai…',
      'p.atWork': 'au travail…',
      'p.finishedIn': 'fini en {time}',
      'p.failed': 'échec',
      'p.failure': '{lens} : échec (essai {attempt}{cause}){next}',
      'p.timeout': 'délai dépassé',
      'p.modelBusy': 'modèle saturé',
      'p.retrying': ', nouvel essai lancé',
      'p.leadError': 'Erreur du lead',
      'p.newSession': 'La session précédente du lead n’existe plus (supprimée ?) : il continue dans une nouvelle session, à partir de l’historique du run et des fichiers du projet.',
      'p.unknown': 'inconnue',
      'p.actionEnd': 'Action {state} ({turns}){resume}.',
      'p.resumeHint': ' : Reprendre pour continuer',
      'p.chatStart': 'Le chat Copilot (l’éléphant) demande {count} goldfish ({engine}modèle {model}).',
      'p.chatEnd': '{completed} goldfish sur {total} ont rendu leur rapport ; la suite se passe dans le chat Copilot.',
      'p.turn': 'tour {n}',
      'p.deliverableWritten': 'Livrable écrit : {path}',
      'p.read': 'lire',
      'p.readHere': 'Lire ici',
      'p.deliverableHeading': 'Livrable — {title}',
      'p.findingsHeading': '{lens} — constats',
      'p.loading': 'Chargement…',
      'p.notFound': 'Rapport introuvable (déplacé ou supprimé ?).',
      'p.dunce': 'Willy',
      'p.resumeSeparator': '— Reprise —',
      'p.language': 'langue {language}',

      'html.noAction': 'Aucune action en cours : cliquez sur « Lancer une action », ou demandez une revue à l’agent egm du chat Copilot (outil #egmGoldfish).',
      'html.start': 'Lancer une action',
      'html.resume': 'Reprendre',
      'html.resumeTitle': 'Reprendre une action mise en pause, arrêtée ou interrompue',
      'p.addComment': 'Commenter',
      'p.addCommentTitle': 'Ajouter un commentaire pour l’éléphant sous les lignes sélectionnées (<!-- --> dans le fichier)',
      'p.commentPlaceholder': 'Votre commentaire pour l’éléphant…',
      'p.commentSave': 'Enregistrer',
      'p.commentSaving': 'Enregistrement…',
      'p.commentCancel': 'Annuler',
      'p.commentEdit': 'Modifier',
      'p.commentDelete': 'Supprimer',
      'p.commentDeleteConfirm': 'Supprimer ?',
      'p.comment.changed': 'Le fichier a changé depuis son affichage : le voici à jour, recommencez.',
      'p.comment.missing': 'Le fichier n’a pas pu être écrit (il est hors du projet, ou n’existe plus).',
      'p.comment.notLead': 'Les commentaires ne vont que dans les documents de l’éléphant.',
      'html.freeAnswer': 'Ou répondez librement : une précision (envoyée avec l’option cliquée), un autre choix…',
      'html.answerInComments': 'Ma réponse est en commentaires',
      'html.answerInCommentsTitle': 'Dire à l’éléphant que vous avez répondu par des commentaires <!-- --> dans le document',
      'html.roomyOn': 'Plus de place',
      'html.roomyOnTitle': 'Replier les blocs Éléphant, Goldfish et Journal pour agrandir la question',
      'html.roomyOff': 'Afficher les blocs',
      'html.roomyOffTitle': 'Déplier les blocs Éléphant, Goldfish et Journal',
      'p.answerInComments': 'J’ai répondu par des commentaires <!-- --> dans {file} : lis-les et tiens-en compte.',
      'p.theDocument': 'le document',
      'theme.title': 'EGM Office : thème du bureau',
      'engine.title': 'EGM Office : moteur',
      'engine.placeholder': 'La CLI qui fait tourner l’éléphant et les goldfish, pour les prochaines actions',
      'engine.current': 'actuel',
      'engine.found': 'installé',
      'engine.missing': 'introuvable',
      'engine.copilot': 'Par défaut. Utilise votre abonnement GitHub Copilot.',
      'engine.claude': 'Utilise votre abonnement Claude ou une clé d’API Anthropic.',
      'engine.codex': 'Utilise votre compte ChatGPT, ou un modèle local (LM Studio, Ollama).',
      'theme.placeholder': 'La pièce du bureau, appliquée aussitôt',
      'theme.current': 'actuel',
      'theme.randomDetail': 'Une pièce tirée au hasard à chaque ouverture du bureau ; la choisir à nouveau en tire une autre',
      'theme.noneDetail': 'Pas de pièce : une icône dit ce qui se passe',
      'theme.random': 'Aléatoire',
      'theme.classic': 'Bureau classique',
      'theme.forest': 'Forêt',
      'theme.space': 'Vaisseau spatial',
      'theme.fantasy': 'Moyen Âge fantasy',
      'theme.fair': 'Fête foraine',
      'theme.ocean': 'Fond marin',
      'theme.pirate': 'Navire pirate',
      'theme.none': 'Aucun thème',
      'demo.title': 'Démo d’EGM Office',
      'demo.placeholder': 'Une action simulée, jouée dans le panneau',
      'demo.brainstorm': 'Démo brainstorm',
      'demo.review': 'Démo revue',
      'demo.noToken': 'aucun modèle, aucun jeton',
      'demo.separator': 'Démo : aucun modèle, aucun jeton',
      'demo.brainstormDetail': 'Sept goldfish, un brief, une question à laquelle répondre : joué dans le panneau',
      'demo.reviewDetail': 'Étape 7 avec trois goldfish, leurs rapports, une question à laquelle répondre : joué dans le panneau',
      'ext.busyDemo': 'EGM Office : une action est en cours ; la démo pourra démarrer une fois terminée.',
      'html.stop': 'Arrêter',
      'html.help': 'Aide',
      'html.helpTitle': 'Commandes, personnages, lumières et réglages',
      'html.office': 'Le bureau',
      'html.sceneLabel': 'Bureau animé : l’éléphant et les goldfish',
      'html.elephantAsks': 'L’éléphant vous demande',
      'html.yourAnswer': 'Votre réponse',
      'html.answer': 'Répondre',
      'html.askHelp': 'Demander de l’aide',
      'html.askHelpTitle': 'Demander à Willy de vous aider à répondre à l’éléphant ; la réponse reste la vôtre',
      'html.helperTitle': 'Willy vous aide',
      'html.helperModel': 'Modèle',
      'html.helperPlaceholder': 'Votre question à Willy (Ctrl+Entrée pour envoyer)',
      'html.helperSend': 'Envoyer',
      'html.helperClose': 'Fermer l’aide',
      'html.helperResume': 'Reprendre la conversation précédente',
      'html.helperResumeTitle': 'Continuer l’aide donnée à la question précédente (le document et les rapports ont pu changer depuis)',
      'html.helperFresh': 'Repartir d’une conversation neuve',
      'html.helperFreshTitle': 'Ne pas reprendre : cette question ouvre une conversation neuve',
      'html.askStart': 'Lancer',
      'html.askHint': 'Entrée va à la ligne ; Ctrl+Entrée lance l’action.',
      'html.findings': 'Constats',
      'html.close': 'Fermer',
      'html.closeFindings': 'Fermer les constats',
      'html.closeHelp': 'Fermer l’aide',
      'html.elephant': 'Éléphant',
      'html.noElephantFile': 'Aucun fichier de l’éléphant.',
      'html.noGoldfish': 'Aucun goldfish au travail.',
      'html.earlier': 'Rapports précédents',
      'html.journal': 'Journal',
      'html.helpBody': `
      <h3>Lancer une action</h3>
      <ul>
        <li><strong>Depuis ce bureau</strong> : « Lancer une action », puis l’action, le modèle de l’éléphant, celui des goldfish (Copilot, Claude ou Codex, selon le moteur), la langue, puis les arguments : l’idée d’un brainstorm, les consignes d’une rédaction ou le changement d’EGM Lite se tapent ici, dans le bureau, sur plusieurs lignes (<kbd>Ctrl</kbd>+<kbd>Entrée</kbd> pour lancer). Revue et Rapport de dérive proposent les fichiers Markdown du projet ; Résolution, les rapports à résoudre. Rédaction propose d’abord le document de départ (brief, RFC, design ; « Automatique » : <code>concepts_brief.md</code>, sinon <code>discussion_summary.md</code>), puis ses consignes ; ce document s’affiche dans le bloc Éléphant, marqué « départ » et en lecture seule.</li>
        <li><strong>Depuis la palette</strong> (<kbd>Ctrl</kbd>+<kbd>Maj</kbd>+<kbd>P</kbd>) : <code>EGM Office: Lancer une action EGM</code>, <code>Reprendre une action EGM</code>, <code>Arrêter l’action en cours</code>, <code>Ouvrir le bureau</code>, <code>Changer le thème du bureau</code>, <code>Changer le moteur</code>, <code>Initialiser un projet</code>, <code>Démo (aucun modèle, aucun jeton)</code> (un brainstorm ou une revue joués sans modèle, pour découvrir le bureau), <code>Rechercher une mise à jour</code>. Bouton « EGM Office » dans la barre d’état.</li>
        <li><strong>Depuis le chat Copilot, avec le skill <code>/egm-office</code></strong> : l’action tourne ici et le chat la suit (étapes, constats, questions de l’éléphant).</li>
        <li><strong>Depuis le chat Copilot, avec l’agent <code>egm</code></strong> (mode classique, installé avec <code>--with-office</code>) : l’agent reste l’éléphant dans le chat et confie ses goldfish à ce bureau par l’outil <code>#egmGoldfish</code>.</li>
      </ul>

      <h3>Le skill <code>/egm-office</code></h3>
      <p class="muted">Avec <code>--with-office</code>, le skill <code>egm-office</code> pilote ce bureau par les outils <code>egmOffice_start</code>, <code>egmOffice_resume</code>, <code>egmOffice_answer</code>, <code>egmOffice_status</code> et <code>egmOffice_stop</code> : l’agent vous pose les questions de l’éléphant dans le chat et transmet vos réponses. Ces questions ne s’affichent pas dans le bureau : le journal indique « Question de l’éléphant posée dans le chat Copilot », avec un lien « répondre ici » en secours.</p>
      <table>
        <tr><td><code>/egm-office review &lt;document.md&gt;</code></td><td>Revue Goldfish d’un document (étapes 5 à 9)</td></tr>
        <tr><td><code>/egm-office brainstorm &lt;idée&gt;</code></td><td>Explorer une idée avec 7 goldfish</td></tr>
        <tr><td><code>/egm-office draft</code>, <code>review-loop</code>, <code>resolve</code>, <code>lite</code>, <code>drift-report</code></td><td>Autres workflows EGM, avec leurs arguments</td></tr>
        <tr><td><code>/egm-office resume [message]</code></td><td>Reprendre une action mise en pause, arrêtée ou interrompue (choix de l’action dans VS Code ; le message va à l’éléphant)</td></tr>
      </table>
      <p class="muted">Si les outils manquent, cochez le groupe EGM Office dans la liste des outils du chat.</p>

      <h3>Commandes du chat avec l’agent <code>egm</code> (mode classique)</h3>
      <p class="muted">Dans le chat Copilot, choisissez l’agent <strong>egm</strong> puis tapez une commande suivie de ses arguments. L’agent reste l’éléphant dans le chat ; ses goldfish passent par ce bureau si EGM a été installé avec <code>--with-office</code>.</p>
      <table>
        <tr><td><code>/egm-brainstorm &lt;idée&gt;</code></td><td>Explorer une idée, puis revue par 7 goldfish ; produit <code>concepts_brief.md</code></td></tr>
        <tr><td><code>/egm-draft [consignes]</code></td><td>Rédiger la spécification à partir du brief</td></tr>
        <tr><td><code>/egm-review &lt;document.md&gt;</code></td><td>Revue Goldfish étape par étape (5 à 9)</td></tr>
        <tr><td><code>/egm-review-loop &lt;document.md&gt;</code></td><td>Revue et corrections en boucle</td></tr>
        <tr><td><code>/egm-resolve &lt;rapport&gt;</code></td><td>Classer et traiter les constats d’un rapport</td></tr>
        <tr><td><code>/egm-lite &lt;changement&gt;</code></td><td>Protocole rapide en cinq étapes</td></tr>
        <tr><td><code>/egm-drift-report &lt;spécification&gt;</code></td><td>Écarts entre la spécification et le code</td></tr>
        <tr><td><code>/egm-bootstrap</code></td><td>Documenter les dossiers du dépôt (README par dossier)</td></tr>
        <tr><td><code>#egmGoldfish</code></td><td>Outil qui lance des goldfish dans ce bureau (l’agent l’utilise seul ; on peut aussi le citer dans un message)</td></tr>
      </table>
      <p class="muted">Pour choisir le dossier des livrables, ajoutez au message : <code>EGM artifact directory: docs/designs</code>.</p>

      <h3>Qui fait quoi</h3>
      <ul>
        <li><strong>L’éléphant</strong> (bureau du haut) : le lead. Il suit le workflow EGM officiel, écrit les livrables, synthétise les rapports et vous pose les questions (bulle « ? »). Pendant que les goldfish travaillent, il se lève au bout de quelques secondes et se promène dans le bureau, s’arrête derrière un goldfish pour regarder par-dessus son épaule, puis regagne vite son bureau dès qu’il a quelque chose à faire (son tour, une question, la fin de l’action).</li>
        <li><strong>Les goldfish</strong> : les relecteurs, un poste et une couleur par lentille. Chacun arrive avec un contexte neuf, en lecture seule, relit, affiche ses constats en bulle puis repart en laissant une enveloppe sur son bureau (fermée tant que le rapport n’est pas lu). Seules les enveloppes de la dernière vague restent sur les bureaux. Cliquez sur un goldfish ou son poste, sa bulle ou son nom dans la liste pour lire ses constats sur tout le bureau (« Fermer » ou <kbd>Échap</kbd> pour revenir) ; « fichier » dans la liste, ou « Ouvrir dans l’éditeur », ouvre le rapport. Les rapports des vagues précédentes sont dans « Rapports précédents », avec leur numéro de vague. Après la réouverture de VS Code, la dernière action est réaffichée telle qu’elle a été laissée (en pause, arrêtée…). Les fichiers écrits par l’éléphant sont dans l’encart « Éléphant », au-dessus.</li>
        <li><strong>Les livrables de l’éléphant</strong> : quand l’éléphant écrit un document (synthèse, rapport, brief…), une enveloppe apparaît sur son bureau. Cliquez sur son bureau, ou sur « lire » dans le journal, pour le lire ici ; s’il y en a plusieurs, la liste en haut du lecteur permet de passer de l’un à l’autre.</li>
        <li><strong>Commentaires</strong> : dans un document de l’éléphant (pas dans les rapports des goldfish), sélectionnez des lignes puis « Commenter » pour laisser une note à l’éléphant en dessous (un commentaire <code>&lt;!-- --&gt;</code> écrit dans le fichier). Les commentaires du fichier s’affichent en vert, avec « Modifier » et « Supprimer ».</li>
        <li><strong>Willy</strong>, le personnage au bonnet d’âne : il vous aide à répondre aux questions de l’éléphant (voir plus bas). Le reste du temps, il occupe les chaises libres (7 goldfish au plus travaillent en même temps, pour 8 postes) et, comme les autres, s’habille selon le thème de la pièce.</li>
        <li><strong>Au repos</strong> : sans action en cours, ou quelques secondes après la fin ou l’arrêt d’une action, l’éléphant et Willy s’endorment (« zzz ») et la nuit tombe sur le bureau (pièce assombrie, lampes éteintes, ciel étoilé aux fenêtres) ; le jour revient au lancement suivant.</li>
      </ul>
      <ul class="lenses" id="help-lenses"></ul>

      <h3>Lumières et étapes</h3>
      <ul>
        <li>Revue : <span class="dot blue"></span> étape 5 et 8 (vue d’ensemble), <span class="dot teal"></span> étape 6 (compréhension), <span class="dot red"></span> étape 7 (revue critique), <span class="dot green"></span> étape 9 (prêt à implémenter).</li>
        <li>Brainstorm : <span class="dot violet"></span> violet. Pulsation <span class="dot amber"></span> ambre : l’éléphant attend votre réponse. Lumière chaude : action terminée.</li>
      </ul>

      <h3>Validations, pause et reprise</h3>
      <ul>
        <li>Les questions de l’éléphant s’affichent à droite du bureau (de l’icône sans thème ; en dessous si le panneau est étroit). Les validations EGM s’affichent en boutons (option par défaut en bleu), avec en dessous une zone de texte pour répondre librement : une précision envoyée avec l’option cliquée, ou un autre choix (<kbd>Ctrl</kbd>+<kbd>Entrée</kbd> pour répondre). « Ma réponse est en commentaires » (une fois que l’éléphant a écrit un document) lui dit que vous avez répondu par des commentaires <code>&lt;!-- --&gt;</code> dans ce document. L’icône d’agrandissement en haut à droite de la question (avec un thème) replie les blocs Éléphant, Goldfish et Journal pour donner toute la hauteur du panneau à la question, le bureau restant visible ; l’icône de réduction ou un clic sur le titre d’un bloc les déplie. Le choix est gardé pour les questions suivantes. « Demander de l’aide » replie la question et ouvre une conversation avec Willy, qui se lève : choisissez son modèle, posez votre question, puis « Utiliser dans ma réponse » recopie sa réponse dans la vôtre, que vous envoyez vous-même. Willy lit le projet mais n’écrit rien, avec le moteur de l’action ; chaque message coûte une requête. Chaque question ouvre une conversation neuve ; « Reprendre la conversation précédente » continue la dernière. Les conversations sont gardées dans le dossier <code>help/</code> de l’action, avec un lien dans le journal. Sans thème, l’icône montre Willy pendant qu’il vous aide.</li>
        <li>« Arrêter » coupe l’éléphant et les goldfish ; les rapports déjà écrits restent.</li>
        <li>« Reprendre » relance une action mise en pause, arrêtée ou interrompue sur la même session de l’éléphant, avec un message facultatif (« les modifications sont faites ») ; le journal précédent est réaffiché. Une action arrêtée sur une question de l’éléphant, sans document modifié depuis, réaffiche aussitôt cette question : votre réponse part à l’éléphant comme si rien ne s’était arrêté, sans requête de plus. Des commentaires ajoutés entre-temps aux documents de l’éléphant ne comptent pas comme une modification. Une action arrêtée pendant que l’éléphant traitait votre réponse reprend son tour en lui redonnant cette réponse.</li>
      </ul>

      <h3>Réglages et fichiers</h3>
      <ul>
        <li><code>egmOffice.uiLanguage</code> : langue de cette interface (anglais, français, espagnol, allemand, ou celle de VS Code).</li>
        <li><code>egmOffice.engine</code> : moteur de l’éléphant et des goldfish, GitHub Copilot CLI (par défaut), Claude Code (<code>egmOffice.claudePath</code> ; à défaut de <code>claude</code> dans le PATH, le binaire de l’extension Claude Code for VS Code) ou Codex CLI (<code>egmOffice.codexPath</code> ; OpenAI ou un modèle local réglé dans <code>~/.codex/config.toml</code>). Une action reprise garde son moteur.</li>
        <li><code>egmOffice.theme</code> : apparence du bureau (bureau classique, forêt, vaisseau spatial, Moyen Âge fantasy, fête foraine, fond marin, navire pirate), les personnages en costume assorti, et les rapports laissés sur les bureaux aussi (une enveloppe au bureau classique, une feuille pliée, une tablette, un parchemin scellé, une glace, un coquillage à perle, une chope de bière) ; <strong>Aléatoire</strong> (par défaut) tire une de ces pièces à chaque ouverture du panneau ; ou <strong>Aucun thème</strong> : pas de pièce, une icône dit ce qui se passe, encadrée de la couleur de l’étape, les questions à sa droite et le journal sur la moitié basse (cliquez un nom dans les listes pour lire son rapport).</li>
        <li><code>egmOffice.checkUpdates</code> : une fois par jour, cherche une version plus récente d’EGM Office dans la dernière release et propose de l’installer (<code>EGM Office: Rechercher une mise à jour</code> pour chercher tout de suite). Elle ne met pas EGM lui-même à jour : quand EGM installé pour le projet ou l’utilisateur est plus ancien qu’EGM Office, celle-ci propose, à l’ouverture du projet et avant une action, de relancer son installeur (<em>Mettre à jour</em>, <em>Plus tard</em> ou <em>Ne plus demander pour cette version</em>).</li>
        <li><code>egmOffice.language</code> (langue des échanges et des livrables, ou « Demander à chaque action »), <code>egmOffice.maxParallel</code>, <code>egmOffice.goldfishModel</code> (goldfish lancés par <code>#egmGoldfish</code>), <code>egmOffice.copilotPath</code>, <code>egmOffice.fontSize</code> (taille du texte du bureau, 9 à 24 px ; l’animation garde sa taille).</li>
        <li>Livrables EGM : dans le projet, comme en mode classique. Fichiers de travail (requêtes, réponses des goldfish, journal) : <code>.egm-office/</code>, à ignorer dans git.</li>
        <li>Chaque goldfish consomme une requête au modèle (Copilot, Claude Code ou Codex) : 7 pour un brainstorm, une dizaine pour une revue complète. La démo n’en consomme aucune.</li>
      </ul>`,
    },

    es: {
      'action.egm-brainstorm.label': 'Lluvia de ideas',
      'action.egm-brainstorm.detail': 'Explorar una idea con 7 goldfish',
      'action.egm-brainstorm.prompt': 'Idea o concepto a explorar',
      'action.egm-draft.label': 'Redacción',
      'action.egm-draft.detail': 'Redactar la especificación a partir del brief',
      'action.egm-draft.prompt': 'Instrucciones (opcional)',
      'action.egm-review.label': 'Revisión',
      'action.egm-review.detail': 'Revisión Goldfish de un documento (etapas 5 a 9)',
      'action.egm-review.prompt': 'Documento a revisar',
      'action.egm-review-loop.label': 'Bucle de revisión',
      'action.egm-review-loop.detail': 'Revisión y correcciones en bucle',
      'action.egm-review-loop.prompt': 'Documento a revisar',
      'action.egm-resolve.label': 'Resolución',
      'action.egm-resolve.detail': 'Tratar los hallazgos de un informe',
      'action.egm-resolve.prompt': 'Informe y documento afectados',
      'action.egm-lite.label': 'EGM Lite',
      'action.egm-lite.detail': 'Protocolo rápido para iteraciones pequeñas',
      'action.egm-lite.prompt': 'Cambio a tratar',
      'action.egm-drift-report.label': 'Informe de desviación',
      'action.egm-drift-report.detail': 'Diferencias entre la especificación y el código',
      'action.egm-drift-report.prompt': 'Especificación a comparar',
      'action.chat': 'Goldfish del chat de Copilot',

      'ext.noFolder': 'EGM Office: no hay ninguna carpeta abierta. ¿Abrir la carpeta del proyecto?',
      'ext.openFolder': 'Abrir una carpeta…',
      'ext.openFolderLabel': 'Abrir este proyecto',
      'ext.notInstalledOffer': 'EGM Office: EGM no está instalado ni para {folder} ni para su usuario. ¿Instalarlo ahora, desde la última versión publicada?',
      'ext.installProject': 'Para este proyecto',
      'ext.installUser': 'Para todos mis proyectos',
      'ext.installTerminal': 'EGM Office: instalar EGM',
      'ext.installed': 'EGM Office: EGM está instalado.',
      'ext.alreadyInstalled': 'EGM Office: EGM ya está instalado para este proyecto.',
      'ext.egmUpdateOffer': 'EGM Office: EGM {version} está instalado {where}; EGM Office está en {office}. ¿Actualizar EGM?',
      'ext.egmUpdateProject': 'en este proyecto',
      'ext.egmUpdateUser': 'para su usuario',
      'ext.egmUpdate': 'Actualizar',
      'ext.egmUpdateLater': 'Más tarde',
      'ext.egmUpdateSkip': 'No volver a preguntar para esta versión',
      'ext.egmUpdateBusy': 'EGM Office: hay una acción en curso. La actualización de EGM se volverá a proponer cuando termine.',
      'ext.egmUpdateTerminal': 'EGM Office: actualizar EGM',
      'ext.egmUpdated': 'EGM Office: EGM está actualizado a {version}.',
      'ext.installedStart': 'Iniciar una acción',
      'ext.updateAvailable': 'EGM Office {version} está disponible (instalada: {current}).',
      'ext.updateInstall': 'Actualizar',
      'ext.updateNotes': 'Notas de la versión',
      'ext.updateSkip': 'Omitir esta versión',
      'ext.updateDownloading': 'EGM Office: descargando y comprobando la versión {version}…',
      'ext.updated': 'EGM Office {version} está instalada. Recargue la ventana para usarla.',
      'ext.updatedBusy': 'EGM Office {version} está instalada. Recargue la ventana para usarla (esto detiene la acción en curso; podrá reanudarse).',
      'ext.updateReload': 'Recargar la ventana',
      'ext.upToDate': 'EGM Office {version} está actualizada.',
      'ext.updateFailed': 'EGM Office: la actualización falló ({error}).',
      'ext.pickProject': 'Proyecto en el que trabajar',
      'ext.claudeMissing': 'EGM Office: no se encuentra Claude Code. Instale Claude Code (comando `claude`) o la extensión «Claude Code for VS Code», o indique el ejecutable en el ajuste «egmOffice.claudePath»; si no, vuelva a poner «egmOffice.engine» en Copilot.',
      'ext.busyStart': 'EGM Office: todavía hay una acción en curso, la oficina la muestra. Deténgala antes de iniciar otra.',
      'ext.busyResume': 'EGM Office: todavía hay una acción en curso, la oficina la muestra. Deténgala antes de reanudar otra.',
      'ext.noRuns': 'EGM Office: no hay ninguna acción que reanudar en este proyecto.',
      'ext.engineError': 'EGM Office: no se pudo cargar el motor (se requiere VS Code 1.100+ con Node 22.18+): {error}',
      'ext.ended': 'EGM Office: acción {label} {status}.',
      'ext.canResume': ' Se puede reanudar.',
      'ext.noQuestion': 'EGM Office: no hay ninguna pregunta pendiente.',
      'ext.answerTitle': 'EGM Office: respuesta al elefante',
      'ext.truncated': '[… informe truncado]',
      'ext.statusTooltip': 'Abrir la oficina EGM Office e iniciar una acción (lluvia de ideas, revisión…) — motor: {engine}',

      'role.lead': 'el elefante',
      'role.goldfish': 'los goldfish',
      'model.sameAsLead': 'Como el elefante',
      'model.sameAsLeadDesc': 'mismo modelo ({model})',
      'model.typedBefore': 'Modelo escrito anteriormente',
      'model.lastChoice': 'última elección',
      'model.other': 'Otro…',
      'model.placeholder': 'auto o un modelo concreto',
      'model.claudeAuto': 'Modelo predeterminado de Claude Code (sin --model)',
      'model.claudeOpus': 'Claude Opus, última versión',
      'model.claudeSonnet': 'Claude Sonnet, última versión',
      'model.claudeHaiku': 'Claude Haiku, última versión (rápido, económico)',
      'model.claudeOtherDesc': 'Escribir un alias o el nombre completo de un modelo Claude',
      'model.claudeTitle': 'EGM Office: modelo de Claude Code para {role}',
      'model.claudeInputTitle': 'Modelo de Claude Code (--model) para {role}',
      'model.claudeInputPlaceholder': 'alias (opus, sonnet, haiku) o nombre completo del modelo',
      'ext.codexMissing': 'EGM Office: no se encuentra Codex CLI. Instálelo (npm install -g @openai/codex), inicie sesión o configure un modelo local, o indique el ejecutable en el ajuste «egmOffice.codexPath»; si no, vuelva a poner «egmOffice.engine» en Copilot.',
      'ext.engineMissing': 'EGM Office: no se encuentra {engine}, las acciones no pueden iniciarse con este motor. ¿Instalarlo ahora? (comando: {command})',
      'ext.engineInstall': 'Instalar',
      'ext.engineDocs': 'Documentación',
      'ext.engineBack': 'Volver a Copilot CLI',
      'ext.engineSignIn': 'EGM Office: una vez instalado {engine}, inicie sesión desde un terminal ({signIn}); la próxima acción lo usará. Si VS Code no lo encuentra, reinicie VS Code.',
      'model.codexAuto': 'El modelo de su configuración de Codex (~/.codex/config.toml, sin -m)',
      'model.codexOtherDesc': 'Escribir un nombre de modelo, tal como lo conoce Codex',
      'model.codexTitle': 'EGM Office: modelo de Codex para {role}',
      'model.codexInputTitle': 'Modelo de Codex (-m) para {role}',
      'model.codexInputPlaceholder': 'nombre del modelo (p. ej. gpt-5.5, u openai/gpt-oss-20b con un proveedor local)',
      'tool.costCodex': 'una llamada a Codex por revisor',
      'model.copilotAuto': 'Copilot elige el modelo',
      'model.copilotOtherDesc': 'Escribir un identificador de modelo de Copilot CLI',
      'model.copilotTitle': 'EGM Office: modelo de Copilot para {role}',
      'model.copilotInputTitle': 'Identificador del modelo de Copilot CLI para {role}',
      'model.copilotInputPlaceholder': 'p. ej. claude-sonnet-5.5',
      'lang.title': 'EGM Office: idioma de esta acción',
      'lang.placeholder': 'Intercambios, validaciones, entregables e instrucciones de los goldfish (ajuste «egmOffice.language» para no volver a preguntar)',
      'lang.lastChoice': 'última elección',
      'lang.otherTitle': 'Idioma (en inglés, p. ej. Dutch)',

      'start.title': 'EGM Office: acción a iniciar',
      'start.placeholder': 'Lluvia de ideas, revisión…',
      'file.openInEditor': 'abierto en el editor · ',
      'file.modified': 'modificado el {date}',
      'file.goldfishDetail': 'informe bruto del revisor · {date} · {path}',
      'pick.other': 'Escribir otra cosa…',
      'pick.otherDesc': 'una ruta, varios archivos o una instrucción',
      'pick.placeholder': '{prompt}: elija un archivo, o escriba una ruta o una instrucción y pulse Intro',
      'pick.placeholderEmpty': '{prompt}: no se encontró ningún archivo, escriba una ruta o una instrucción y pulse Intro',
      'pick.use': 'Usar «{text}»',
      'pick.useDesc': 'tal como se escribió',
      'resolve.projectReports': 'Informes de revisión del proyecto',
      'resolve.goldfishReports': 'Informes de los goldfish (últimas ejecuciones de EGM Office)',
      'resolve.reportTitle': '{title} — informe (1/2)',
      'resolve.reportPrompt': 'Informe de hallazgos a resolver',
      'resolve.none': 'Dejar que el elefante lo encuentre',
      'resolve.noneDesc': 'a partir del informe',
      'resolve.docTitle': '{title} — documento afectado (2/2)',
      'resolve.docPrompt': 'Documento a corregir',
      'draft.sourceTitle': '{title} — documento de partida',
      'draft.sourcePrompt': 'Brief, RFC o diseño del que parte la especificación',
      'draft.auto': 'Automático',
      'draft.autoNone': 'ni concepts_brief.md ni discussion_summary.md: el elefante preguntará',
      'draft.instructionsFrom': 'Instrucciones (opcional) — a partir de {source}',
      'resume.title': 'EGM Office: acción a reanudar',
      'resume.placeholder': 'La más reciente primero',
      'resume.messageTitle': 'EGM Office: mensaje para el elefante',
      'resume.messagePrompt': 'Opcional: lo que cambió desde la pausa (el lead vuelve a leer el documento y reanuda la etapa en curso).',
      'resume.messagePlaceholder': 'P. ej.: los cambios del documento están hechos, reanuda la revisión.',
      'turns_one': '{n} turno',
      'turns_other': '{n} turnos',

      'tool.costClaude': 'una llamada a Claude Code por revisor',
      'tool.costCopilot': 'una solicitud de Copilot por revisor',
      'help.costCopilot': 'una solicitud de Copilot por mensaje',
      'help.costClaude': 'una llamada a Claude Code por mensaje',
      'help.costCodex': 'una llamada a Codex por mensaje',
      'help.noQuestion': 'Willy solo ayuda mientras el elefante espera una respuesta.',
      'help.engineError': 'No se pudo cargar el motor de EGM Office.',
      'tool.goldfishAtWork': 'EGM Office: {count} goldfish trabajando…',
      'tool.goldfishTitle': 'EGM Office: iniciar goldfish',
      'tool.goldfishMessage_one': '{count} revisor Goldfish, en un proceso {engine} nuevo, de solo lectura (modelo `{model}`, {cost}). Aparecerá en la oficina EGM Office.',
      'tool.goldfishMessage_other': '{count} revisores Goldfish, cada uno en un proceso {engine} nuevo, de solo lectura (modelo `{model}`, {cost}). Aparecerán en la oficina EGM Office.',
      'tool.startRunning': 'EGM Office: {workflow} en curso…',
      'tool.startTitle': 'EGM Office: iniciar una acción',
      'tool.startMessage': 'Iniciar `{workflow}` en la oficina EGM Office{target}. A continuación se piden el modelo del elefante y el de los goldfish; cada goldfish consume una solicitud.',
      'tool.startTarget': ' sobre `{args}`',
      'tool.resumeRunning': 'EGM Office: reanudando una acción…',
      'tool.resumeTitle': 'EGM Office: reanudar una acción',
      'tool.resumeMessage': 'Elegir la acción pausada, detenida o interrumpida a reanudar; el elefante continúa en la misma sesión.',
      'tool.answerRunning': 'EGM Office: respuesta enviada al elefante ({answer})…',
      'tool.statusRunning': 'EGM Office: siguiendo la acción…',
      'tool.stopRunning': 'EGM Office: deteniendo la acción…',
      'tool.stopTitle': 'EGM Office: detener la acción',
      'tool.stopMessage': 'El elefante y los goldfish que trabajan se detienen; los informes ya escritos se conservan.',

      'status.done': 'terminada',
      'status.failed': 'fallida',
      'status.stopped': 'detenida',
      'status.max-turns': 'interrumpida (demasiados turnos)',
      'status.running': 'interrumpida (VS Code cerrado)',
      'status.paused': 'en pausa',
      'models.one': 'modelo {model}',
      'models.both': 'elefante {lead} · goldfish {goldfish}',

      'lens.zoom_out': 'Visión de conjunto',
      'lens.inventive_catalyst': 'Catalizador inventivo',
      'lens.comprehension': 'Comprensión',
      'lens.design_critic': 'Crítica de diseño',
      'lens.structural': 'Estructura',
      'lens.style': 'Estilo',
      'lens.implementation_readiness': 'Listo para implementar',
      'lens.codebase_details': 'Detalles del código',
      'stage.brainstorm': 'Lluvia de ideas',
      'stage.5': 'Etapa 5 — Visión de conjunto inicial',
      'stage.6': 'Etapa 6 — Prueba de comprensión',
      'stage.7': 'Etapa 7 — Revisión crítica',
      'stage.8': 'Etapa 8 — Visión de conjunto final',
      'stage.9': 'Etapa 9 — Listo para implementar',
      'sev.blocker_one': '{n} bloqueante',
      'sev.blocker_other': '{n} bloqueantes',
      'sev.major_one': '{n} mayor',
      'sev.major_other': '{n} mayores',
      'sev.nit_one': '{n} menor',
      'sev.nit_other': '{n} menores',
      'p.noFindings': 'ningún hallazgo clasificado',
      'p.openInEditor': 'Abrir en el editor',
      'p.openInEditorFile': 'Abrir en el editor: {path}',
      'p.openReport': 'Abrir el informe',
      'p.readReport': 'Leer el informe: {name}',
      'p.readDeliverable': 'Leer el entregable: {name}',
      'p.readSource': 'Leer el documento de partida: {name}',
      'p.source': 'partida',
      'p.sourceHeading': 'Documento de partida — {title}',
      'p.file': 'archivo',
      'p.wave': 'oleada {n}',
      'p.helperYou': 'Usted',
      'p.helperDunce': 'Willy',
      'p.helperUse': 'Usar en mi respuesta',
      'p.helperStopped': 'Detenido.',
      'p.helperError': 'Willy no pudo responder: {error}',
      'p.helperLogged_one': 'Ayuda de Willy: {n} intercambio',
      'p.helperLogged_other': 'Ayuda de Willy: {n} intercambios',
      'p.helperFolded_one': '{n} intercambio · {last}',
      'p.helperFolded_other': '{n} intercambios · {last}',
      'p.helperFoldedEmpty': 'Hacer una pregunta a Willy',
      'p.helperThinking': 'Willy está pensando…',
      'p.gateFolded_one': '{question} ({n} opción)',
      'p.gateFolded_other': '{question} ({n} opciones)',
      'p.dunceHelping': 'Willy le está ayudando: haga clic para mostrar la ayuda',
      'p.previousWave': 'oleada anterior',
      'p.earlierReports': 'Informes anteriores ({n})',
      'p.yourAnswer': 'Su respuesta: {text}',
      'p.yourChatAnswer': 'Su respuesta (chat): {text}',
      'p.chatQuestion': 'Pregunta del elefante hecha en el chat de Copilot.',
      'p.answerHere': 'responder aquí',
      'p.showQuestion': 'Mostrar la pregunta en la oficina',
      'p.state.idle': 'en reposo',
      'p.now.idle': 'En reposo',
      'p.now.thinking': 'El elefante está pensando',
      'p.now.question': 'El elefante te hace una pregunta',
      'p.now.helping': 'Willy le está ayudando',
      'p.now.goldfish': 'Los goldfish están trabajando',
      'p.now.done': 'Terminado',
      'p.now.stopped': 'Detenido',
      'p.now.error': 'Algo ha fallado',
      'p.state.starting': 'iniciando',
      'p.state.working': 'trabajando',
      'p.state.waiting': 'espera su respuesta',
      'p.state.chatQuestion': 'pregunta hecha en el chat',
      'p.state.stopping': 'deteniendo…',
      'p.state.goldfishWorking': 'goldfish trabajando',
      'p.state.sentToChat': 'informes enviados al chat',
      'p.state.tooManyTurns': 'demasiados turnos',
      'p.resumedAction': 'Acción reanudada.',
      'p.launched': 'Acción iniciada ({models}).',
      'p.resumedSession': 'Reanudada en la misma sesión ({models}).',
      'p.interrupted': 'Acción interrumpida ({status}).',
      'p.thinking': 'El elefante piensa (turno {turn})…',
      'p.turnDone': 'Turno {turn} terminado en {time}',
      'p.newAttempt': 'nuevo intento…',
      'p.atWork': 'trabajando…',
      'p.finishedIn': 'terminado en {time}',
      'p.failed': 'fallo',
      'p.failure': '{lens}: fallo (intento {attempt}{cause}){next}',
      'p.timeout': 'tiempo agotado',
      'p.modelBusy': 'modelo saturado',
      'p.retrying': ', nuevo intento iniciado',
      'p.leadError': 'Error del lead',
      'p.newSession': 'La sesión anterior del lead ya no existe (¿eliminada?): continúa en una sesión nueva, a partir del historial de la ejecución y de los archivos del proyecto.',
      'p.unknown': 'desconocido',
      'p.actionEnd': 'Acción {state} ({turns}){resume}.',
      'p.resumeHint': ': Reanudar para continuar',
      'p.chatStart': 'El chat de Copilot (el elefante) pide {count} goldfish ({engine}modelo {model}).',
      'p.chatEnd': '{completed} de {total} goldfish entregaron su informe; lo demás ocurre en el chat de Copilot.',
      'p.turn': 'turno {n}',
      'p.deliverableWritten': 'Entregable escrito: {path}',
      'p.read': 'leer',
      'p.readHere': 'Leer aquí',
      'p.deliverableHeading': 'Entregable — {title}',
      'p.findingsHeading': '{lens} — hallazgos',
      'p.loading': 'Cargando…',
      'p.notFound': 'Informe no encontrado (¿movido o eliminado?).',
      'p.dunce': 'Willy',
      'p.resumeSeparator': '— Reanudación —',
      'p.language': 'idioma {language}',

      'html.noAction': 'Ninguna acción en curso: haga clic en «Iniciar una acción», o pida una revisión al agente egm del chat de Copilot (herramienta #egmGoldfish).',
      'html.start': 'Iniciar una acción',
      'html.resume': 'Reanudar',
      'html.resumeTitle': 'Reanudar una acción pausada, detenida o interrumpida',
      'p.addComment': 'Comentar',
      'p.addCommentTitle': 'Añadir un comentario para el elefante bajo las líneas seleccionadas (<!-- --> en el archivo)',
      'p.commentPlaceholder': 'Su comentario para el elefante…',
      'p.commentSave': 'Guardar',
      'p.commentSaving': 'Guardando…',
      'p.commentCancel': 'Cancelar',
      'p.commentEdit': 'Editar',
      'p.commentDelete': 'Eliminar',
      'p.commentDeleteConfirm': '¿Eliminar?',
      'p.comment.changed': 'El archivo cambió desde que se mostró: aquí está actualizado, inténtelo de nuevo.',
      'p.comment.missing': 'No se pudo escribir el archivo (está fuera del proyecto o ya no existe).',
      'p.comment.notLead': 'Los comentarios solo van en los documentos del elefante.',
      'html.freeAnswer': 'O responda libremente: una precisión (enviada con la opción pulsada), otra elección…',
      'html.answerInComments': 'Mi respuesta está en comentarios',
      'html.answerInCommentsTitle': 'Decir al elefante que respondió con comentarios <!-- --> en el documento',
      'html.roomyOn': 'Más espacio',
      'html.roomyOnTitle': 'Plegar los bloques Elefante, Goldfish y Registro para agrandar la pregunta',
      'html.roomyOff': 'Mostrar los bloques',
      'html.roomyOffTitle': 'Desplegar los bloques Elefante, Goldfish y Registro',
      'p.answerInComments': 'Respondí con comentarios <!-- --> en {file}: léelos y tenlos en cuenta.',
      'p.theDocument': 'el documento',
      'theme.title': 'EGM Office: tema de la oficina',
      'engine.title': 'EGM Office: motor',
      'engine.placeholder': 'La CLI que ejecuta al elefante y a los goldfish, para las próximas acciones',
      'engine.current': 'actual',
      'engine.found': 'instalado',
      'engine.missing': 'no encontrado',
      'engine.copilot': 'Por defecto. Usa su suscripción a GitHub Copilot.',
      'engine.claude': 'Usa su suscripción a Claude o una clave de API de Anthropic.',
      'engine.codex': 'Usa su cuenta de ChatGPT o un modelo local (LM Studio, Ollama).',
      'theme.placeholder': 'La sala de la oficina, aplicada al instante',
      'theme.current': 'actual',
      'theme.randomDetail': 'Una sala elegida al azar cada vez que se abre la oficina; elegirla de nuevo saca otra',
      'theme.noneDetail': 'Sin sala: un icono dice lo que pasa',
      'theme.random': 'Aleatorio',
      'theme.classic': 'Oficina clásica',
      'theme.forest': 'Bosque',
      'theme.space': 'Nave espacial',
      'theme.fantasy': 'Fantasía medieval',
      'theme.fair': 'Feria',
      'theme.ocean': 'Fondo marino',
      'theme.pirate': 'Barco pirata',
      'theme.none': 'Sin tema',
      'demo.title': 'Demostración de EGM Office',
      'demo.placeholder': 'Una acción simulada, reproducida en el panel',
      'demo.brainstorm': 'Demo de brainstorming',
      'demo.review': 'Demo de revisión',
      'demo.noToken': 'sin modelo, sin tokens',
      'demo.separator': 'Demostración: sin modelo, sin tokens',
      'demo.brainstormDetail': 'Siete goldfish, un brief, una pregunta que responder: reproducido en el panel',
      'demo.reviewDetail': 'Paso 7 con tres goldfish, sus informes, una pregunta que responder: reproducido en el panel',
      'ext.busyDemo': 'EGM Office: hay una acción en curso; la demostración podrá empezar cuando termine.',
      'html.stop': 'Detener',
      'html.help': 'Ayuda',
      'html.helpTitle': 'Comandos, personajes, luces y ajustes',
      'html.office': 'La oficina',
      'html.sceneLabel': 'Oficina animada: el elefante y los goldfish',
      'html.elephantAsks': 'El elefante le pregunta',
      'html.yourAnswer': 'Su respuesta',
      'html.answer': 'Responder',
      'html.askHelp': 'Pedir ayuda',
      'html.askHelpTitle': 'Pedir a Willy que le ayude a responder al elefante; la respuesta sigue siendo suya',
      'html.helperTitle': 'Willy le ayuda',
      'html.helperModel': 'Modelo',
      'html.helperPlaceholder': 'Su pregunta a Willy (Ctrl+Intro para enviar)',
      'html.helperSend': 'Enviar',
      'html.helperClose': 'Cerrar la ayuda',
      'html.helperResume': 'Retomar la conversación anterior',
      'html.helperResumeTitle': 'Continuar la ayuda dada a la pregunta anterior (el documento y los informes pueden haber cambiado desde entonces)',
      'html.helperFresh': 'Empezar una conversación nueva',
      'html.helperFreshTitle': 'No retomar: esta pregunta abre una conversación nueva',
      'html.askStart': 'Iniciar',
      'html.askHint': 'Intro pasa a la línea siguiente; Ctrl+Intro inicia la acción.',
      'html.findings': 'Hallazgos',
      'html.close': 'Cerrar',
      'html.closeFindings': 'Cerrar los hallazgos',
      'html.closeHelp': 'Cerrar la ayuda',
      'html.elephant': 'Elefante',
      'html.noElephantFile': 'Ningún archivo del elefante.',
      'html.noGoldfish': 'Ningún goldfish trabajando.',
      'html.earlier': 'Informes anteriores',
      'html.journal': 'Registro',
      'html.helpBody': `
      <h3>Iniciar una acción</h3>
      <ul>
        <li><strong>Desde esta oficina</strong>: «Iniciar una acción», luego la acción, el modelo del elefante, el de los goldfish (Copilot, Claude o Codex, según el motor), el idioma, luego los argumentos: la idea de una lluvia de ideas, las instrucciones de una redacción o el cambio de EGM Lite se escriben aquí, en la oficina, en varias líneas (<kbd>Ctrl</kbd>+<kbd>Intro</kbd> para iniciar). Revisión e Informe de desviación proponen los archivos Markdown del proyecto; Resolución, los informes a resolver. Redacción propone primero el documento de partida (brief, RFC, diseño; «Automático»: <code>concepts_brief.md</code>, si no <code>discussion_summary.md</code>), luego sus instrucciones; ese documento se muestra en el bloque Elefante, marcado «partida» y de solo lectura.</li>
        <li><strong>Desde la paleta de comandos</strong> (<kbd>Ctrl</kbd>+<kbd>Mayús</kbd>+<kbd>P</kbd>): <code>EGM Office: Iniciar una acción EGM</code>, <code>Reanudar una acción EGM</code>, <code>Detener la acción en curso</code>, <code>Abrir la oficina</code>, <code>Cambiar el tema de la oficina</code>, <code>Cambiar el motor</code>, <code>Inicializar un proyecto</code>, <code>Demostración (sin modelo, sin tokens)</code> (una lluvia de ideas o una revisión jugadas sin modelo, para descubrir la oficina), <code>Buscar actualizaciones</code>. Botón «EGM Office» en la barra de estado.</li>
        <li><strong>Desde el chat de Copilot, con el skill <code>/egm-office</code></strong>: la acción se ejecuta aquí y el chat la sigue (etapas, hallazgos, preguntas del elefante).</li>
        <li><strong>Desde el chat de Copilot, con el agente <code>egm</code></strong> (modo clásico, instalado con <code>--with-office</code>): el agente sigue siendo el elefante en el chat y confía sus goldfish a esta oficina mediante la herramienta <code>#egmGoldfish</code>.</li>
      </ul>

      <h3>El skill <code>/egm-office</code></h3>
      <p class="muted">Con <code>--with-office</code>, el skill <code>egm-office</code> dirige esta oficina mediante las herramientas <code>egmOffice_start</code>, <code>egmOffice_resume</code>, <code>egmOffice_answer</code>, <code>egmOffice_status</code> y <code>egmOffice_stop</code>: el agente le hace las preguntas del elefante en el chat y transmite sus respuestas. Estas preguntas no se muestran en la oficina: el registro indica «Pregunta del elefante hecha en el chat de Copilot», con un enlace «responder aquí» de reserva.</p>
      <table>
        <tr><td><code>/egm-office review &lt;documento.md&gt;</code></td><td>Revisión Goldfish de un documento (etapas 5 a 9)</td></tr>
        <tr><td><code>/egm-office brainstorm &lt;idea&gt;</code></td><td>Explorar una idea con 7 goldfish</td></tr>
        <tr><td><code>/egm-office draft</code>, <code>review-loop</code>, <code>resolve</code>, <code>lite</code>, <code>drift-report</code></td><td>Otros workflows EGM, con sus argumentos</td></tr>
        <tr><td><code>/egm-office resume [mensaje]</code></td><td>Reanudar una acción pausada, detenida o interrumpida (la acción se elige en VS Code; el mensaje va al elefante)</td></tr>
      </table>
      <p class="muted">Si faltan las herramientas, marque el grupo EGM Office en la lista de herramientas del chat.</p>

      <h3>Comandos del chat con el agente <code>egm</code> (modo clásico)</h3>
      <p class="muted">En el chat de Copilot, elija el agente <strong>egm</strong> y escriba un comando seguido de sus argumentos. El agente sigue siendo el elefante en el chat; sus goldfish pasan por esta oficina si EGM se instaló con <code>--with-office</code>.</p>
      <table>
        <tr><td><code>/egm-brainstorm &lt;idea&gt;</code></td><td>Explorar una idea y luego revisión por 7 goldfish; produce <code>concepts_brief.md</code></td></tr>
        <tr><td><code>/egm-draft [instrucciones]</code></td><td>Redactar la especificación a partir del brief</td></tr>
        <tr><td><code>/egm-review &lt;documento.md&gt;</code></td><td>Revisión Goldfish etapa por etapa (5 a 9)</td></tr>
        <tr><td><code>/egm-review-loop &lt;documento.md&gt;</code></td><td>Revisión y correcciones en bucle</td></tr>
        <tr><td><code>/egm-resolve &lt;informe&gt;</code></td><td>Clasificar y tratar los hallazgos de un informe</td></tr>
        <tr><td><code>/egm-lite &lt;cambio&gt;</code></td><td>Protocolo rápido en cinco etapas</td></tr>
        <tr><td><code>/egm-drift-report &lt;especificación&gt;</code></td><td>Diferencias entre la especificación y el código</td></tr>
        <tr><td><code>/egm-bootstrap</code></td><td>Documentar las carpetas del repositorio (un README por carpeta)</td></tr>
        <tr><td><code>#egmGoldfish</code></td><td>Herramienta que inicia goldfish en esta oficina (el agente la usa solo; también se puede citar en un mensaje)</td></tr>
      </table>
      <p class="muted">Para elegir la carpeta de los entregables, añada al mensaje: <code>EGM artifact directory: docs/designs</code>.</p>

      <h3>Quién hace qué</h3>
      <ul>
        <li><strong>El elefante</strong> (escritorio de arriba): el lead. Sigue el workflow EGM oficial, escribe los entregables, sintetiza los informes y le hace las preguntas (burbuja «?»). Mientras los goldfish trabajan, se levanta al cabo de unos segundos y pasea por la oficina, se detiene detrás de un goldfish para mirar por encima de su hombro y vuelve deprisa a su escritorio en cuanto tiene algo que hacer (su turno, una pregunta, el fin de la acción).</li>
        <li><strong>Los goldfish</strong>: los revisores, un puesto y un color por lente. Cada uno llega con un contexto nuevo, de solo lectura, revisa, muestra sus hallazgos en una burbuja y se va dejando un sobre en su escritorio (cerrado mientras no se lea el informe). Solo los sobres de la última oleada quedan en los escritorios. Haga clic en un goldfish o su puesto, su burbuja o su nombre en la lista para leer sus hallazgos en toda la oficina («Cerrar» o <kbd>Esc</kbd> para volver); «archivo» en la lista, o «Abrir en el editor», abre el informe. Los informes de oleadas anteriores están en «Informes anteriores», con su número de oleada. Al reabrir VS Code, la última acción se muestra tal como quedó (en pausa, detenida…). Los archivos escritos por el elefante están en el recuadro «Elefante», arriba.</li>
        <li><strong>Los entregables del elefante</strong>: cuando el elefante escribe un documento (síntesis, informe, brief…), aparece un sobre en su escritorio. Haga clic en su escritorio, o en «leer» en el registro, para leerlo aquí; si hay varios, la lista de arriba del lector permite pasar de uno a otro.</li>
        <li><strong>Comentarios</strong>: en un documento del elefante (no en los informes de los goldfish), seleccione líneas y luego «Comentar» para dejarle una nota al elefante debajo (un comentario <code>&lt;!-- --&gt;</code> escrito en el archivo). Los comentarios del archivo se muestran en verde, con «Editar» y «Eliminar».</li>
        <li><strong>Willy</strong>, el personaje del gorro de burro: le ayuda a responder a las preguntas del elefante (ver más abajo). El resto del tiempo ocupa las sillas libres (como mucho 7 goldfish trabajan a la vez, para 8 puestos) y, como los demás, se viste según el tema de la sala.</li>
        <li><strong>En reposo</strong>: sin acción en curso, o unos segundos después del final o la detención de una acción, el elefante y Willy se duermen («zzz») y cae la noche en la oficina (sala oscura, lámparas apagadas, cielo estrellado en las ventanas); el día vuelve con la siguiente acción.</li>
      </ul>
      <ul class="lenses" id="help-lenses"></ul>

      <h3>Luces y etapas</h3>
      <ul>
        <li>Revisión: <span class="dot blue"></span> etapas 5 y 8 (visión de conjunto), <span class="dot teal"></span> etapa 6 (comprensión), <span class="dot red"></span> etapa 7 (revisión crítica), <span class="dot green"></span> etapa 9 (listo para implementar).</li>
        <li>Lluvia de ideas: <span class="dot violet"></span> violeta. Pulso <span class="dot amber"></span> ámbar: el elefante espera su respuesta. Luz cálida: acción terminada.</li>
      </ul>

      <h3>Validaciones, pausa y reanudación</h3>
      <ul>
        <li>Las preguntas del elefante se muestran a la derecha de la oficina (del icono sin tema; debajo si el panel es estrecho). Las validaciones EGM se muestran como botones (opción por defecto en azul), con debajo un cuadro de texto para responder libremente: una precisión enviada con la opción pulsada, u otra elección (<kbd>Ctrl</kbd>+<kbd>Intro</kbd> para responder). «Mi respuesta está en comentarios» (cuando el elefante ya ha escrito un documento) le dice que respondió con comentarios <code>&lt;!-- --&gt;</code> en ese documento. El icono de ampliar arriba a la derecha de la pregunta (con un tema) pliega los bloques Elefante, Goldfish y Registro para dar a la pregunta toda la altura del panel, con la oficina siempre visible; el icono de reducir o un clic en el título de un bloque los despliega. La elección se mantiene para las siguientes preguntas. «Pedir ayuda» pliega la pregunta y abre una conversación con Willy, que se levanta: elija su modelo, haga su pregunta y «Usar en mi respuesta» copia su respuesta en la suya, que usted envía. Willy lee el proyecto pero no escribe nada, con el motor de la acción; cada mensaje cuesta una solicitud. Cada pregunta abre una conversación nueva; «Retomar la conversación anterior» continúa la última. Las conversaciones se guardan en la carpeta <code>help/</code> de la acción, enlazadas desde el diario. Sin tema, el icono muestra a Willy mientras le ayuda.</li>
        <li>«Detener» detiene al elefante y a los goldfish; los informes ya escritos se conservan.</li>
        <li>«Reanudar» relanza una acción pausada, detenida o interrumpida en la misma sesión del elefante, con un mensaje opcional («los cambios están hechos»); se vuelve a mostrar el registro anterior. Una acción detenida en una pregunta del elefante, sin documentos modificados desde entonces, vuelve a mostrar esa pregunta de inmediato: su respuesta va al elefante como si nada se hubiera detenido, sin solicitud adicional. Los comentarios añadidos mientras tanto a los documentos del elefante no cuentan como un cambio. Una acción detenida mientras el elefante trabajaba en su respuesta reanuda su turno y le vuelve a dar esa respuesta.</li>
      </ul>

      <h3>Ajustes y archivos</h3>
      <ul>
        <li><code>egmOffice.uiLanguage</code>: idioma de esta interfaz (inglés, francés, español, alemán, o el de VS Code).</li>
        <li><code>egmOffice.engine</code>: motor del elefante y de los goldfish, GitHub Copilot CLI (por defecto), Claude Code (<code>egmOffice.claudePath</code>; sin <code>claude</code> en el PATH, el binario de la extensión Claude Code for VS Code) o Codex CLI (<code>egmOffice.codexPath</code>; OpenAI o un modelo local configurado en <code>~/.codex/config.toml</code>). Una acción reanudada conserva su motor.</li>
        <li><code>egmOffice.theme</code>: aspecto de la oficina (oficina clásica, bosque, nave espacial, fantasía medieval, feria, fondo marino, barco pirata), con los personajes disfrazados a juego, y también los informes dejados en los escritorios (un sobre en la oficina clásica, una hoja doblada, una tableta, un pergamino sellado, un helado, una almeja con perla, una jarra de cerveza); <strong>Aleatorio</strong> (por defecto) elige una de estas salas cada vez que se abre el panel; o <strong>Sin tema</strong>: sin sala, un icono dice lo que pasa, enmarcado en el color de la etapa, las preguntas a su derecha y el diario en la mitad inferior (pulse un nombre en las listas para leer su informe).</li>
        <li><code>egmOffice.checkUpdates</code>: una vez al día, busca una versión más reciente de EGM Office en la última release y propone instalarla (<code>EGM Office: Buscar actualizaciones</code> para buscar ahora). No actualiza EGM en sí: cuando EGM instalado para el proyecto o el usuario es más antiguo que EGM Office, esta propone, al abrir el proyecto y antes de una acción, volver a ejecutar su instalador (<em>Actualizar</em>, <em>Más tarde</em> o <em>No volver a preguntar para esta versión</em>).</li>
        <li><code>egmOffice.language</code> (idioma de los intercambios y entregables, o «Preguntar en cada acción»), <code>egmOffice.maxParallel</code>, <code>egmOffice.goldfishModel</code> (goldfish iniciados por <code>#egmGoldfish</code>), <code>egmOffice.copilotPath</code>, <code>egmOffice.fontSize</code> (tamaño del texto de la oficina, de 9 a 24 px; la animación conserva su tamaño).</li>
        <li>Entregables EGM: en el proyecto, como en el modo clásico. Archivos de trabajo (solicitudes, respuestas de los goldfish, registro): <code>.egm-office/</code>, a ignorar en git.</li>
        <li>Cada goldfish consume una petición al modelo (Copilot, Claude Code o Codex): 7 para una lluvia de ideas, una decena para una revisión completa. La demostración no consume ninguna.</li>
      </ul>`,
    },

    de: {
      'action.egm-brainstorm.label': 'Brainstorming',
      'action.egm-brainstorm.detail': 'Eine Idee mit 7 Goldfischen erkunden',
      'action.egm-brainstorm.prompt': 'Zu erkundende Idee oder Konzept',
      'action.egm-draft.label': 'Entwurf',
      'action.egm-draft.detail': 'Die Spezifikation aus dem Briefing schreiben',
      'action.egm-draft.prompt': 'Anweisungen (optional)',
      'action.egm-review.label': 'Review',
      'action.egm-review.detail': 'Goldfish-Review eines Dokuments (Phasen 5 bis 9)',
      'action.egm-review.prompt': 'Zu prüfendes Dokument',
      'action.egm-review-loop.label': 'Review-Schleife',
      'action.egm-review-loop.detail': 'Review und Korrekturen in einer Schleife',
      'action.egm-review-loop.prompt': 'Zu prüfendes Dokument',
      'action.egm-resolve.label': 'Auflösung',
      'action.egm-resolve.detail': 'Die Befunde eines Berichts bearbeiten',
      'action.egm-resolve.prompt': 'Betroffener Bericht und betroffenes Dokument',
      'action.egm-lite.label': 'EGM Lite',
      'action.egm-lite.detail': 'Schnelles Protokoll für kleine Iterationen',
      'action.egm-lite.prompt': 'Zu bearbeitende Änderung',
      'action.egm-drift-report.label': 'Abweichungsbericht',
      'action.egm-drift-report.detail': 'Abweichungen zwischen Spezifikation und Code',
      'action.egm-drift-report.prompt': 'Zu vergleichende Spezifikation',
      'action.chat': 'Goldfische aus dem Copilot-Chat',

      'ext.noFolder': 'EGM Office: Kein Ordner ist geöffnet. Projektordner öffnen?',
      'ext.openFolder': 'Ordner öffnen…',
      'ext.openFolderLabel': 'Dieses Projekt öffnen',
      'ext.notInstalledOffer': 'EGM Office: EGM ist weder für {folder} noch für Ihren Benutzer installiert. Jetzt aus dem neuesten Release installieren?',
      'ext.installProject': 'Für dieses Projekt',
      'ext.installUser': 'Für alle meine Projekte',
      'ext.installTerminal': 'EGM Office: EGM installieren',
      'ext.installed': 'EGM Office: EGM ist installiert.',
      'ext.alreadyInstalled': 'EGM Office: EGM ist für dieses Projekt bereits installiert.',
      'ext.egmUpdateOffer': 'EGM Office: EGM {version} ist {where} installiert; EGM Office ist auf {office}. EGM aktualisieren?',
      'ext.egmUpdateProject': 'in diesem Projekt',
      'ext.egmUpdateUser': 'für Ihren Benutzer',
      'ext.egmUpdate': 'Aktualisieren',
      'ext.egmUpdateLater': 'Später',
      'ext.egmUpdateSkip': 'Für diese Version nicht mehr fragen',
      'ext.egmUpdateBusy': 'EGM Office: Eine Aktion läuft. Die Aktualisierung von EGM wird nach ihrem Ende erneut angeboten.',
      'ext.egmUpdateTerminal': 'EGM Office: EGM aktualisieren',
      'ext.egmUpdated': 'EGM Office: EGM ist auf {version} aktualisiert.',
      'ext.installedStart': 'Aktion starten',
      'ext.updateAvailable': 'EGM Office {version} ist verfügbar (installiert: {current}).',
      'ext.updateInstall': 'Aktualisieren',
      'ext.updateNotes': 'Versionshinweise',
      'ext.updateSkip': 'Diese Version überspringen',
      'ext.updateDownloading': 'EGM Office: Version {version} wird heruntergeladen und geprüft…',
      'ext.updated': 'EGM Office {version} ist installiert. Laden Sie das Fenster neu, um es zu verwenden.',
      'ext.updatedBusy': 'EGM Office {version} ist installiert. Laden Sie das Fenster neu, um es zu verwenden (die laufende Aktion wird dabei gestoppt; sie kann fortgesetzt werden).',
      'ext.updateReload': 'Fenster neu laden',
      'ext.upToDate': 'EGM Office {version} ist aktuell.',
      'ext.updateFailed': 'EGM Office: Das Update ist fehlgeschlagen ({error}).',
      'ext.pickProject': 'Projekt, an dem gearbeitet wird',
      'ext.claudeMissing': 'EGM Office: Claude Code wurde nicht gefunden. Installieren Sie Claude Code (Befehl `claude`) oder die Erweiterung „Claude Code for VS Code“, oder geben Sie die ausführbare Datei in der Einstellung „egmOffice.claudePath“ an; andernfalls stellen Sie „egmOffice.engine“ wieder auf Copilot.',
      'ext.busyStart': 'EGM Office: Eine Aktion läuft noch, das Büro zeigt sie an. Stoppen Sie sie, bevor Sie eine andere starten.',
      'ext.busyResume': 'EGM Office: Eine Aktion läuft noch, das Büro zeigt sie an. Stoppen Sie sie, bevor Sie eine andere fortsetzen.',
      'ext.noRuns': 'EGM Office: In diesem Projekt gibt es keine Aktion zum Fortsetzen.',
      'ext.engineError': 'EGM Office: Die Engine konnte nicht geladen werden (VS Code 1.100+ mit Node 22.18+ erforderlich): {error}',
      'ext.ended': 'EGM Office: Aktion {label} {status}.',
      'ext.canResume': ' Sie kann fortgesetzt werden.',
      'ext.noQuestion': 'EGM Office: Keine Frage wartet auf eine Antwort.',
      'ext.answerTitle': 'EGM Office: Antwort an den Elefanten',
      'ext.truncated': '[… Bericht gekürzt]',
      'ext.statusTooltip': 'Das EGM-Office-Büro öffnen und eine Aktion starten (Brainstorming, Review…) — Engine: {engine}',

      'role.lead': 'den Elefanten',
      'role.goldfish': 'die Goldfische',
      'model.sameAsLead': 'Wie der Elefant',
      'model.sameAsLeadDesc': 'gleiches Modell ({model})',
      'model.typedBefore': 'Zuvor eingegebenes Modell',
      'model.lastChoice': 'letzte Wahl',
      'model.other': 'Andere…',
      'model.placeholder': 'auto oder ein bestimmtes Modell',
      'model.claudeAuto': 'Standardmodell von Claude Code (kein --model)',
      'model.claudeOpus': 'Claude Opus, neueste Version',
      'model.claudeSonnet': 'Claude Sonnet, neueste Version',
      'model.claudeHaiku': 'Claude Haiku, neueste Version (schnell, sparsam)',
      'model.claudeOtherDesc': 'Einen Alias oder vollständigen Namen eines Claude-Modells eingeben',
      'model.claudeTitle': 'EGM Office: Claude-Code-Modell für {role}',
      'model.claudeInputTitle': 'Claude-Code-Modell (--model) für {role}',
      'model.claudeInputPlaceholder': 'Alias (opus, sonnet, haiku) oder vollständiger Modellname',
      'ext.codexMissing': 'EGM Office: Codex CLI wurde nicht gefunden. Installieren Sie es (npm install -g @openai/codex), melden Sie sich an oder richten Sie ein lokales Modell ein, oder geben Sie die ausführbare Datei in der Einstellung „egmOffice.codexPath“ an; andernfalls stellen Sie „egmOffice.engine“ wieder auf Copilot.',
      'ext.engineMissing': 'EGM Office: {engine} wurde nicht gefunden, Aktionen können mit dieser Engine nicht starten. Jetzt installieren? (Befehl: {command})',
      'ext.engineInstall': 'Installieren',
      'ext.engineDocs': 'Dokumentation',
      'ext.engineBack': 'Zurück zu Copilot CLI',
      'ext.engineSignIn': 'EGM Office: Sobald {engine} installiert ist, melden Sie sich in einem Terminal an ({signIn}); die nächste Aktion verwendet es. Findet VS Code es nicht, starten Sie VS Code neu.',
      'model.codexAuto': 'Das Modell Ihrer Codex-Konfiguration (~/.codex/config.toml, kein -m)',
      'model.codexOtherDesc': 'Einen Modellnamen eingeben, wie Codex ihn kennt',
      'model.codexTitle': 'EGM Office: Codex-Modell für {role}',
      'model.codexInputTitle': 'Codex-Modell (-m) für {role}',
      'model.codexInputPlaceholder': 'Modellname (z. B. gpt-5.5 oder openai/gpt-oss-20b mit lokalem Anbieter)',
      'tool.costCodex': 'ein Codex-Aufruf pro Prüfer',
      'model.copilotAuto': 'Copilot wählt das Modell',
      'model.copilotOtherDesc': 'Eine Copilot-CLI-Modell-ID eingeben',
      'model.copilotTitle': 'EGM Office: Copilot-Modell für {role}',
      'model.copilotInputTitle': 'Copilot-CLI-Modell-ID für {role}',
      'model.copilotInputPlaceholder': 'z. B. claude-sonnet-5.5',
      'lang.title': 'EGM Office: Sprache dieser Aktion',
      'lang.placeholder': 'Austausch, Freigaben, Ergebnisse und Anweisungen der Goldfische (Einstellung „egmOffice.language“, um nicht mehr zu fragen)',
      'lang.lastChoice': 'letzte Wahl',
      'lang.otherTitle': 'Sprache (auf Englisch, z. B. Dutch)',

      'start.title': 'EGM Office: zu startende Aktion',
      'start.placeholder': 'Brainstorming, Review…',
      'file.openInEditor': 'im Editor geöffnet · ',
      'file.modified': 'geändert am {date}',
      'file.goldfishDetail': 'Rohbericht des Prüfers · {date} · {path}',
      'pick.other': 'Etwas anderes eingeben…',
      'pick.otherDesc': 'ein Pfad, mehrere Dateien oder eine Anweisung',
      'pick.placeholder': '{prompt}: Datei wählen, oder Pfad bzw. Anweisung eingeben und Eingabetaste drücken',
      'pick.placeholderEmpty': '{prompt}: keine Datei gefunden, Pfad oder Anweisung eingeben und Eingabetaste drücken',
      'pick.use': '„{text}“ verwenden',
      'pick.useDesc': 'wie eingegeben',
      'resolve.projectReports': 'Review-Berichte des Projekts',
      'resolve.goldfishReports': 'Berichte der Goldfische (letzte EGM-Office-Läufe)',
      'resolve.reportTitle': '{title} — Bericht (1/2)',
      'resolve.reportPrompt': 'Zu bearbeitender Befundbericht',
      'resolve.none': 'Den Elefanten suchen lassen',
      'resolve.noneDesc': 'anhand des Berichts',
      'resolve.docTitle': '{title} — betroffenes Dokument (2/2)',
      'resolve.docPrompt': 'Zu korrigierendes Dokument',
      'draft.sourceTitle': '{title} — Ausgangsdokument',
      'draft.sourcePrompt': 'Briefing, RFC oder Design, von dem die Spezifikation ausgeht',
      'draft.auto': 'Automatisch',
      'draft.autoNone': 'weder concepts_brief.md noch discussion_summary.md: der Elefant fragt nach',
      'draft.instructionsFrom': 'Anweisungen (optional) — ausgehend von {source}',
      'resume.title': 'EGM Office: fortzusetzende Aktion',
      'resume.placeholder': 'Neueste zuerst',
      'resume.messageTitle': 'EGM Office: Nachricht an den Elefanten',
      'resume.messagePrompt': 'Optional: was sich seit der Pause geändert hat (der Lead liest das Dokument erneut und setzt die aktuelle Phase fort).',
      'resume.messagePlaceholder': 'Z. B.: Die Änderungen am Dokument sind erledigt, setze das Review fort.',
      'turns_one': '{n} Runde',
      'turns_other': '{n} Runden',

      'tool.costClaude': 'ein Claude-Code-Aufruf pro Prüfer',
      'tool.costCopilot': 'eine Copilot-Anfrage pro Prüfer',
      'help.costCopilot': 'eine Copilot-Anfrage pro Nachricht',
      'help.costClaude': 'ein Claude-Code-Aufruf pro Nachricht',
      'help.costCodex': 'ein Codex-Aufruf pro Nachricht',
      'help.noQuestion': 'Willy hilft nur, solange der Elefant auf eine Antwort wartet.',
      'help.engineError': 'Die Engine von EGM Office konnte nicht geladen werden.',
      'tool.goldfishAtWork': 'EGM Office: {count} Goldfische bei der Arbeit…',
      'tool.goldfishTitle': 'EGM Office: Goldfische starten',
      'tool.goldfishMessage_one': '{count} Goldfish-Prüfer, in einem neuen, schreibgeschützten {engine}-Prozess (Modell `{model}`, {cost}). Er erscheint im EGM-Office-Büro.',
      'tool.goldfishMessage_other': '{count} Goldfish-Prüfer, jeder in einem neuen, schreibgeschützten {engine}-Prozess (Modell `{model}`, {cost}). Sie erscheinen im EGM-Office-Büro.',
      'tool.startRunning': 'EGM Office: {workflow} läuft…',
      'tool.startTitle': 'EGM Office: eine Aktion starten',
      'tool.startMessage': '`{workflow}` im EGM-Office-Büro starten{target}. Danach werden das Modell des Elefanten und das der Goldfische abgefragt; jeder Goldfisch verbraucht eine Anfrage.',
      'tool.startTarget': ' für `{args}`',
      'tool.resumeRunning': 'EGM Office: Aktion wird fortgesetzt…',
      'tool.resumeTitle': 'EGM Office: eine Aktion fortsetzen',
      'tool.resumeMessage': 'Die pausierte, gestoppte oder unterbrochene Aktion zum Fortsetzen wählen; der Elefant macht in derselben Sitzung weiter.',
      'tool.answerRunning': 'EGM Office: Antwort an den Elefanten übermittelt ({answer})…',
      'tool.statusRunning': 'EGM Office: Aktion wird verfolgt…',
      'tool.stopRunning': 'EGM Office: Aktion wird gestoppt…',
      'tool.stopTitle': 'EGM Office: die Aktion stoppen',
      'tool.stopMessage': 'Der Elefant und die arbeitenden Goldfische werden gestoppt; bereits geschriebene Berichte bleiben erhalten.',

      'status.done': 'beendet',
      'status.failed': 'fehlgeschlagen',
      'status.stopped': 'gestoppt',
      'status.max-turns': 'unterbrochen (zu viele Runden)',
      'status.running': 'unterbrochen (VS Code geschlossen)',
      'status.paused': 'pausiert',
      'models.one': 'Modell {model}',
      'models.both': 'Elefant {lead} · Goldfische {goldfish}',

      'lens.zoom_out': 'Gesamtbild',
      'lens.inventive_catalyst': 'Erfinderischer Katalysator',
      'lens.comprehension': 'Verständnis',
      'lens.design_critic': 'Designkritik',
      'lens.structural': 'Struktur',
      'lens.style': 'Stil',
      'lens.implementation_readiness': 'Umsetzungsreife',
      'lens.codebase_details': 'Code-Details',
      'stage.brainstorm': 'Brainstorming',
      'stage.5': 'Phase 5 — Erstes Gesamtbild',
      'stage.6': 'Phase 6 — Verständnistest',
      'stage.7': 'Phase 7 — Kritisches Review',
      'stage.8': 'Phase 8 — Abschließendes Gesamtbild',
      'stage.9': 'Phase 9 — Umsetzungsreife',
      'sev.blocker_one': '{n} Blocker',
      'sev.blocker_other': '{n} Blocker',
      'sev.major_one': '{n} schwer',
      'sev.major_other': '{n} schwer',
      'sev.nit_one': '{n} gering',
      'sev.nit_other': '{n} gering',
      'p.noFindings': 'kein eingestufter Befund',
      'p.openInEditor': 'Im Editor öffnen',
      'p.openInEditorFile': 'Im Editor öffnen: {path}',
      'p.openReport': 'Bericht öffnen',
      'p.readReport': 'Bericht lesen: {name}',
      'p.readDeliverable': 'Ergebnis lesen: {name}',
      'p.readSource': 'Ausgangsdokument lesen: {name}',
      'p.source': 'Ausgang',
      'p.sourceHeading': 'Ausgangsdokument — {title}',
      'p.file': 'Datei',
      'p.wave': 'Welle {n}',
      'p.helperYou': 'Sie',
      'p.helperDunce': 'Willy',
      'p.helperUse': 'In meiner Antwort verwenden',
      'p.helperStopped': 'Angehalten.',
      'p.helperError': 'Willy konnte nicht antworten: {error}',
      'p.helperLogged_one': 'Hilfe von Willy: {n} Austausch',
      'p.helperLogged_other': 'Hilfe von Willy: {n} Austausche',
      'p.helperFolded_one': '{n} Austausch · {last}',
      'p.helperFolded_other': '{n} Austausche · {last}',
      'p.helperFoldedEmpty': 'Willy eine Frage stellen',
      'p.helperThinking': 'Willy denkt nach…',
      'p.gateFolded_one': '{question} ({n} Option)',
      'p.gateFolded_other': '{question} ({n} Optionen)',
      'p.dunceHelping': 'Willy hilft Ihnen: klicken, um die Hilfe anzuzeigen',
      'p.previousWave': 'frühere Welle',
      'p.earlierReports': 'Frühere Berichte ({n})',
      'p.yourAnswer': 'Ihre Antwort: {text}',
      'p.yourChatAnswer': 'Ihre Antwort (Chat): {text}',
      'p.chatQuestion': 'Frage des Elefanten im Copilot-Chat gestellt.',
      'p.answerHere': 'hier antworten',
      'p.showQuestion': 'Die Frage im Büro anzeigen',
      'p.state.idle': 'in Ruhe',
      'p.now.idle': 'In Ruhe',
      'p.now.thinking': 'Der Elefant denkt nach',
      'p.now.question': 'Der Elefant stellt Ihnen eine Frage',
      'p.now.helping': 'Willy hilft Ihnen',
      'p.now.goldfish': 'Die Goldfische arbeiten',
      'p.now.done': 'Fertig',
      'p.now.stopped': 'Angehalten',
      'p.now.error': 'Etwas ist schiefgelaufen',
      'p.state.starting': 'startet',
      'p.state.working': 'bei der Arbeit',
      'p.state.waiting': 'wartet auf Ihre Antwort',
      'p.state.chatQuestion': 'Frage im Chat gestellt',
      'p.state.stopping': 'wird gestoppt…',
      'p.state.goldfishWorking': 'Goldfische bei der Arbeit',
      'p.state.sentToChat': 'Berichte an den Chat gesendet',
      'p.state.tooManyTurns': 'zu viele Runden',
      'p.resumedAction': 'Aktion fortgesetzt.',
      'p.launched': 'Aktion gestartet ({models}).',
      'p.resumedSession': 'In derselben Sitzung fortgesetzt ({models}).',
      'p.interrupted': 'Aktion unterbrochen ({status}).',
      'p.thinking': 'Der Elefant denkt nach (Runde {turn})…',
      'p.turnDone': 'Runde {turn} beendet in {time}',
      'p.newAttempt': 'neuer Versuch…',
      'p.atWork': 'bei der Arbeit…',
      'p.finishedIn': 'fertig in {time}',
      'p.failed': 'Fehler',
      'p.failure': '{lens}: Fehler (Versuch {attempt}{cause}){next}',
      'p.timeout': 'Zeitlimit überschritten',
      'p.modelBusy': 'Modell überlastet',
      'p.retrying': ', neuer Versuch gestartet',
      'p.leadError': 'Fehler des Leads',
      'p.newSession': 'Die frühere Sitzung des Leads existiert nicht mehr (gelöscht?): Er macht in einer neuen Sitzung weiter, anhand des Verlaufs und der Dateien des Projekts.',
      'p.unknown': 'unbekannt',
      'p.actionEnd': 'Aktion {state} ({turns}){resume}.',
      'p.resumeHint': ': zum Weitermachen „Fortsetzen“',
      'p.chatStart': 'Der Copilot-Chat (der Elefant) fordert {count} Goldfische an ({engine}Modell {model}).',
      'p.chatEnd': '{completed} von {total} Goldfischen haben ihren Bericht abgegeben; der Rest geschieht im Copilot-Chat.',
      'p.turn': 'Runde {n}',
      'p.deliverableWritten': 'Ergebnis geschrieben: {path}',
      'p.read': 'lesen',
      'p.readHere': 'Hier lesen',
      'p.deliverableHeading': 'Ergebnis — {title}',
      'p.findingsHeading': '{lens} — Befunde',
      'p.loading': 'Wird geladen…',
      'p.notFound': 'Bericht nicht gefunden (verschoben oder gelöscht?).',
      'p.dunce': 'Willy',
      'p.resumeSeparator': '— Fortsetzung —',
      'p.language': 'Sprache {language}',

      'html.noAction': 'Keine Aktion läuft: Klicken Sie auf „Aktion starten“, oder bitten Sie den egm-Agenten im Copilot-Chat um ein Review (Werkzeug #egmGoldfish).',
      'html.start': 'Aktion starten',
      'html.resume': 'Fortsetzen',
      'html.resumeTitle': 'Eine pausierte, gestoppte oder unterbrochene Aktion fortsetzen',
      'p.addComment': 'Kommentieren',
      'p.addCommentTitle': 'Einen Kommentar für den Elefanten unter den markierten Zeilen hinzufügen (<!-- --> in der Datei)',
      'p.commentPlaceholder': 'Ihr Kommentar für den Elefanten…',
      'p.commentSave': 'Speichern',
      'p.commentSaving': 'Wird gespeichert…',
      'p.commentCancel': 'Abbrechen',
      'p.commentEdit': 'Bearbeiten',
      'p.commentDelete': 'Löschen',
      'p.commentDeleteConfirm': 'Löschen?',
      'p.comment.changed': 'Die Datei hat sich seit der Anzeige geändert: hier ist sie aktuell, bitte erneut versuchen.',
      'p.comment.missing': 'Die Datei konnte nicht geschrieben werden (sie liegt außerhalb des Projekts oder existiert nicht mehr).',
      'p.comment.notLead': 'Kommentare gehören nur in die Dokumente des Elefanten.',
      'html.freeAnswer': 'Oder frei antworten: eine Präzisierung (mit der angeklickten Option gesendet), eine andere Wahl…',
      'html.answerInComments': 'Meine Antwort steht in Kommentaren',
      'html.answerInCommentsTitle': 'Dem Elefanten sagen, dass Sie mit <!-- -->-Kommentaren im Dokument geantwortet haben',
      'html.roomyOn': 'Mehr Platz',
      'html.roomyOnTitle': 'Die Blöcke Elefant, Goldfish und Protokoll einklappen, um der Frage mehr Platz zu geben',
      'html.roomyOff': 'Blöcke anzeigen',
      'html.roomyOffTitle': 'Die Blöcke Elefant, Goldfish und Protokoll ausklappen',
      'p.answerInComments': 'Ich habe mit <!-- -->-Kommentaren in {file} geantwortet: lies sie und berücksichtige sie.',
      'p.theDocument': 'das Dokument',
      'theme.title': 'EGM Office: Thema des Büros',
      'engine.title': 'EGM Office: Engine',
      'engine.placeholder': 'Die CLI, die den Elefanten und die Goldfische ausführt, für die nächsten Aktionen',
      'engine.current': 'aktuell',
      'engine.found': 'installiert',
      'engine.missing': 'nicht gefunden',
      'engine.copilot': 'Standard. Nutzt Ihr GitHub-Copilot-Abonnement.',
      'engine.claude': 'Nutzt Ihr Claude-Abonnement oder einen Anthropic-API-Schlüssel.',
      'engine.codex': 'Nutzt Ihr ChatGPT-Konto oder ein lokales Modell (LM Studio, Ollama).',
      'theme.placeholder': 'Der Raum des Büros, sofort angewendet',
      'theme.current': 'aktuell',
      'theme.randomDetail': 'Ein zufällig gewählter Raum bei jedem Öffnen des Büros; erneut gewählt, wird ein anderer gezogen',
      'theme.noneDetail': 'Kein Raum: Ein Symbol zeigt, was gerade passiert',
      'theme.random': 'Zufällig',
      'theme.classic': 'Klassisches Büro',
      'theme.forest': 'Wald',
      'theme.space': 'Raumschiff',
      'theme.fantasy': 'Mittelalter-Fantasy',
      'theme.fair': 'Jahrmarkt',
      'theme.ocean': 'Meeresgrund',
      'theme.pirate': 'Piratenschiff',
      'theme.none': 'Kein Thema',
      'demo.title': 'EGM-Office-Demo',
      'demo.placeholder': 'Eine simulierte Aktion, im Panel abgespielt',
      'demo.brainstorm': 'Demo Brainstorming',
      'demo.review': 'Demo Review',
      'demo.noToken': 'kein Modell, keine Tokens',
      'demo.separator': 'Demo: kein Modell, keine Tokens',
      'demo.brainstormDetail': 'Sieben Goldfische, ein Brief, eine Frage zum Beantworten: im Panel abgespielt',
      'demo.reviewDetail': 'Schritt 7 mit drei Goldfischen, ihren Berichten, einer Frage zum Beantworten: im Panel abgespielt',
      'ext.busyDemo': 'EGM Office: Eine Aktion läuft; die Demo kann starten, sobald sie beendet ist.',
      'html.stop': 'Stoppen',
      'html.help': 'Hilfe',
      'html.helpTitle': 'Befehle, Figuren, Lichter und Einstellungen',
      'html.office': 'Das Büro',
      'html.sceneLabel': 'Animiertes Büro: der Elefant und die Goldfische',
      'html.elephantAsks': 'Der Elefant fragt Sie',
      'html.yourAnswer': 'Ihre Antwort',
      'html.answer': 'Antworten',
      'html.askHelp': 'Um Hilfe bitten',
      'html.askHelpTitle': 'Willy bitten, Ihnen beim Antworten zu helfen; die Antwort an den Elefanten bleibt Ihre',
      'html.helperTitle': 'Willy hilft Ihnen',
      'html.helperModel': 'Modell',
      'html.helperPlaceholder': 'Ihre Frage an Willy (Strg+Eingabe zum Senden)',
      'html.helperSend': 'Senden',
      'html.helperClose': 'Hilfe schließen',
      'html.helperResume': 'Vorheriges Gespräch fortsetzen',
      'html.helperResumeTitle': 'Die Hilfe zur vorherigen Frage fortsetzen (Dokument und Berichte können sich seitdem geändert haben)',
      'html.helperFresh': 'Stattdessen ein neues Gespräch beginnen',
      'html.helperFreshTitle': 'Nicht fortsetzen: Diese Frage beginnt ein neues Gespräch',
      'html.askStart': 'Starten',
      'html.askHint': 'Eingabe beginnt eine neue Zeile; Strg+Eingabe startet die Aktion.',
      'html.findings': 'Befunde',
      'html.close': 'Schließen',
      'html.closeFindings': 'Befunde schließen',
      'html.closeHelp': 'Hilfe schließen',
      'html.elephant': 'Elefant',
      'html.noElephantFile': 'Keine Datei vom Elefanten.',
      'html.noGoldfish': 'Kein Goldfisch bei der Arbeit.',
      'html.earlier': 'Frühere Berichte',
      'html.journal': 'Protokoll',
      'html.helpBody': `
      <h3>Eine Aktion starten</h3>
      <ul>
        <li><strong>In diesem Büro</strong>: „Aktion starten“, dann die Aktion, das Modell des Elefanten, das der Goldfische (Copilot, Claude oder Codex, je nach Engine), die Sprache, dann die Argumente: Die Idee eines Brainstormings, die Anweisungen eines Entwurfs oder die Änderung für EGM Lite werden hier im Büro eingegeben, auf mehreren Zeilen (<kbd>Strg</kbd>+<kbd>Eingabe</kbd> zum Starten). Review und Abweichungsbericht bieten die Markdown-Dateien des Projekts an; Auflösung die zu bearbeitenden Berichte. Entwurf bietet zuerst das Ausgangsdokument an (Briefing, RFC, Design; „Automatisch“: <code>concepts_brief.md</code>, sonst <code>discussion_summary.md</code>), dann die Anweisungen; dieses Dokument erscheint im Block Elefant, als „Ausgang“ markiert und schreibgeschützt.</li>
        <li><strong>Über die Befehlspalette</strong> (<kbd>Strg</kbd>+<kbd>Umschalt</kbd>+<kbd>P</kbd>): <code>EGM Office: EGM-Aktion starten</code>, <code>EGM-Aktion fortsetzen</code>, <code>Laufende Aktion stoppen</code>, <code>Büro öffnen</code>, <code>Thema des Büros ändern</code>, <code>Engine wechseln</code>, <code>Projekt initialisieren</code>, <code>Demo (kein Modell, keine Tokens)</code> (ein Brainstorming oder eine Prüfung ohne Modell gespielt, um das Büro kennenzulernen), <code>Nach Updates suchen</code>. Schaltfläche „EGM Office“ in der Statusleiste.</li>
        <li><strong>Im Copilot-Chat, mit dem Skill <code>/egm-office</code></strong>: Die Aktion läuft hier und der Chat verfolgt sie (Phasen, Befunde, Fragen des Elefanten).</li>
        <li><strong>Im Copilot-Chat, mit dem Agenten <code>egm</code></strong> (klassischer Modus, installiert mit <code>--with-office</code>): Der Agent bleibt der Elefant im Chat und übergibt seine Goldfische über das Werkzeug <code>#egmGoldfish</code> an dieses Büro.</li>
      </ul>

      <h3>Der Skill <code>/egm-office</code></h3>
      <p class="muted">Mit <code>--with-office</code> steuert der Skill <code>egm-office</code> dieses Büro über die Werkzeuge <code>egmOffice_start</code>, <code>egmOffice_resume</code>, <code>egmOffice_answer</code>, <code>egmOffice_status</code> und <code>egmOffice_stop</code>: Der Agent stellt Ihnen die Fragen des Elefanten im Chat und übermittelt Ihre Antworten. Diese Fragen werden im Büro nicht angezeigt: Das Protokoll vermerkt „Frage des Elefanten im Copilot-Chat gestellt“, mit einem Link „hier antworten“ als Ausweg.</p>
      <table>
        <tr><td><code>/egm-office review &lt;dokument.md&gt;</code></td><td>Goldfish-Review eines Dokuments (Phasen 5 bis 9)</td></tr>
        <tr><td><code>/egm-office brainstorm &lt;idee&gt;</code></td><td>Eine Idee mit 7 Goldfischen erkunden</td></tr>
        <tr><td><code>/egm-office draft</code>, <code>review-loop</code>, <code>resolve</code>, <code>lite</code>, <code>drift-report</code></td><td>Weitere EGM-Workflows mit ihren Argumenten</td></tr>
        <tr><td><code>/egm-office resume [nachricht]</code></td><td>Eine pausierte, gestoppte oder unterbrochene Aktion fortsetzen (Auswahl der Aktion in VS Code; die Nachricht geht an den Elefanten)</td></tr>
      </table>
      <p class="muted">Fehlen die Werkzeuge, aktivieren Sie die Gruppe EGM Office in der Werkzeugliste des Chats.</p>

      <h3>Chat-Befehle mit dem Agenten <code>egm</code> (klassischer Modus)</h3>
      <p class="muted">Wählen Sie im Copilot-Chat den Agenten <strong>egm</strong> und geben Sie einen Befehl mit seinen Argumenten ein. Der Agent bleibt der Elefant im Chat; seine Goldfische laufen über dieses Büro, wenn EGM mit <code>--with-office</code> installiert wurde.</p>
      <table>
        <tr><td><code>/egm-brainstorm &lt;idee&gt;</code></td><td>Eine Idee erkunden, dann Review durch 7 Goldfische; erzeugt <code>concepts_brief.md</code></td></tr>
        <tr><td><code>/egm-draft [anweisungen]</code></td><td>Die Spezifikation aus dem Briefing schreiben</td></tr>
        <tr><td><code>/egm-review &lt;dokument.md&gt;</code></td><td>Goldfish-Review Phase für Phase (5 bis 9)</td></tr>
        <tr><td><code>/egm-review-loop &lt;dokument.md&gt;</code></td><td>Review und Korrekturen in einer Schleife</td></tr>
        <tr><td><code>/egm-resolve &lt;bericht&gt;</code></td><td>Die Befunde eines Berichts einordnen und bearbeiten</td></tr>
        <tr><td><code>/egm-lite &lt;änderung&gt;</code></td><td>Schnelles Protokoll in fünf Schritten</td></tr>
        <tr><td><code>/egm-drift-report &lt;spezifikation&gt;</code></td><td>Abweichungen zwischen Spezifikation und Code</td></tr>
        <tr><td><code>/egm-bootstrap</code></td><td>Die Ordner des Repositorys dokumentieren (eine README pro Ordner)</td></tr>
        <tr><td><code>#egmGoldfish</code></td><td>Werkzeug, das Goldfische in diesem Büro startet (der Agent nutzt es selbst; man kann es auch in einer Nachricht nennen)</td></tr>
      </table>
      <p class="muted">Um den Ordner der Ergebnisse zu wählen, fügen Sie der Nachricht hinzu: <code>EGM artifact directory: docs/designs</code>.</p>

      <h3>Wer macht was</h3>
      <ul>
        <li><strong>Der Elefant</strong> (oberer Schreibtisch): der Lead. Er folgt dem offiziellen EGM-Workflow, schreibt die Ergebnisse, fasst die Berichte zusammen und stellt Ihnen die Fragen (Blase „?“). Während die Goldfische arbeiten, steht er nach ein paar Sekunden auf, spaziert durch das Büro und bleibt hinter einem Goldfisch stehen, um ihm über die Schulter zu schauen; sobald er etwas zu tun hat (sein Zug, eine Frage, das Ende der Aktion), eilt er an seinen Schreibtisch zurück.</li>
        <li><strong>Die Goldfische</strong>: die Prüfer, ein Platz und eine Farbe pro Linse. Jeder kommt mit frischem Kontext, schreibgeschützt, prüft, zeigt seine Befunde in einer Blase und geht wieder, wobei er einen Umschlag auf seinem Schreibtisch lässt (geschlossen, solange der Bericht nicht gelesen ist). Nur die Umschläge der letzten Welle bleiben auf den Schreibtischen. Klicken Sie auf einen Goldfisch oder seinen Platz, seine Blase oder seinen Namen in der Liste, um seine Befunde im ganzen Büro zu lesen („Schließen“ oder <kbd>Esc</kbd> zum Zurückkehren); „Datei“ in der Liste oder „Im Editor öffnen“ öffnet den Bericht. Berichte früherer Wellen stehen unter „Frühere Berichte“, mit ihrer Wellennummer. Nach dem erneuten Öffnen von VS Code wird die letzte Aktion so angezeigt, wie sie verlassen wurde (pausiert, gestoppt…). Die vom Elefanten geschriebenen Dateien stehen oben im Kasten „Elefant“.</li>
        <li><strong>Die Ergebnisse des Elefanten</strong>: Wenn der Elefant ein Dokument schreibt (Zusammenfassung, Bericht, Briefing…), erscheint ein Umschlag auf seinem Schreibtisch. Klicken Sie auf seinen Schreibtisch oder auf „lesen“ im Protokoll, um es hier zu lesen; bei mehreren wechselt die Liste oben im Leser zwischen ihnen.</li>
        <li><strong>Kommentare</strong>: In einem Dokument des Elefanten (nicht in den Berichten der Goldfische) Zeilen markieren, dann „Kommentieren“, um dem Elefanten darunter eine Notiz zu hinterlassen (ein <code>&lt;!-- --&gt;</code>-Kommentar, in die Datei geschrieben). Kommentare der Datei erscheinen grün, mit „Bearbeiten“ und „Löschen“.</li>
        <li><strong>Willy</strong>, die Figur mit der Eselsmütze: hilft Ihnen, die Fragen des Elefanten zu beantworten (siehe unten). Sonst besetzt er die freien Stühle (höchstens 7 Goldfische arbeiten gleichzeitig, für 8 Plätze) und kleidet sich wie die anderen passend zum Thema des Raums.</li>
        <li><strong>In Ruhe</strong>: Ohne laufende Aktion, oder einige Sekunden nach dem Ende oder Stoppen einer Aktion, schlafen der Elefant und Willy ein („zzz“) und es wird Nacht im Büro (abgedunkelter Raum, Lampen aus, Sternenhimmel in den Fenstern); der Tag kehrt mit der nächsten Aktion zurück.</li>
      </ul>
      <ul class="lenses" id="help-lenses"></ul>

      <h3>Lichter und Phasen</h3>
      <ul>
        <li>Review: <span class="dot blue"></span> Phasen 5 und 8 (Gesamtbild), <span class="dot teal"></span> Phase 6 (Verständnis), <span class="dot red"></span> Phase 7 (kritisches Review), <span class="dot green"></span> Phase 9 (Umsetzungsreife).</li>
        <li>Brainstorming: <span class="dot violet"></span> violett. <span class="dot amber"></span> Bernsteinfarbenes Pulsieren: Der Elefant wartet auf Ihre Antwort. Warmes Licht: Aktion beendet.</li>
      </ul>

      <h3>Freigaben, Pause und Fortsetzung</h3>
      <ul>
        <li>Die Fragen des Elefanten erscheinen rechts vom Büro (ohne Thema rechts vom Symbol; darunter, wenn das Panel schmal ist). EGM-Freigaben erscheinen als Schaltflächen (Standardoption in Blau), darunter ein Textfeld für eine freie Antwort: eine Präzisierung, die mit der geklickten Option gesendet wird, oder eine andere Wahl (<kbd>Strg</kbd>+<kbd>Eingabe</kbd> zum Antworten). „Meine Antwort steht in Kommentaren“ (sobald der Elefant ein Dokument geschrieben hat) sagt ihm, dass Sie mit <code>&lt;!-- --&gt;</code>-Kommentaren in diesem Dokument geantwortet haben. Das Vergrößern-Symbol oben rechts in der Frage (mit Thema) klappt die Blöcke Elefant, Goldfish und Protokoll ein, damit die Frage die ganze Höhe des Panels erhält, das Büro bleibt sichtbar; das Verkleinern-Symbol oder ein Klick auf den Titel eines Blocks klappt sie wieder aus. Die Wahl bleibt für die nächsten Fragen erhalten. „Um Hilfe bitten“ klappt die Frage ein und öffnet ein Gespräch mit Willy, der aufsteht: Modell wählen, Frage stellen, dann kopiert „In meiner Antwort verwenden“ seine Antwort in Ihre, die Sie selbst senden. Willy liest das Projekt, schreibt aber nichts, mit der Engine der Aktion; jede Nachricht kostet eine Anfrage. Jede Frage beginnt ein neues Gespräch; „Vorheriges Gespräch fortsetzen“ setzt das letzte fort. Die Gespräche bleiben im Ordner <code>help/</code> der Aktion, verlinkt im Protokoll. Ohne Thema zeigt das Symbol Willy, solange er hilft.</li>
        <li>„Stoppen“ hält den Elefanten und die Goldfische an; bereits geschriebene Berichte bleiben erhalten.</li>
        <li>„Fortsetzen“ startet eine pausierte, gestoppte oder unterbrochene Aktion in derselben Sitzung des Elefanten neu, mit einer optionalen Nachricht („die Änderungen sind erledigt“); das frühere Protokoll wird wieder angezeigt. Eine Aktion, die bei einer Frage des Elefanten angehalten wurde und deren Dokumente seitdem unverändert sind, zeigt diese Frage sofort wieder an: Ihre Antwort geht an den Elefanten, als wäre nichts unterbrochen worden, ohne zusätzliche Anfrage. Kommentare, die inzwischen in den Dokumenten des Elefanten hinzugefügt wurden, zählen nicht als Änderung. Eine Aktion, die gestoppt wurde, während der Elefant Ihre Antwort bearbeitete, setzt seinen Zug fort und gibt ihm diese Antwort erneut.</li>
      </ul>

      <h3>Einstellungen und Dateien</h3>
      <ul>
        <li><code>egmOffice.uiLanguage</code>: Sprache dieser Oberfläche (Englisch, Französisch, Spanisch, Deutsch oder die von VS Code).</li>
        <li><code>egmOffice.engine</code>: Engine des Elefanten und der Goldfische, GitHub Copilot CLI (Standard), Claude Code (<code>egmOffice.claudePath</code>; ohne <code>claude</code> im PATH die Binärdatei der Erweiterung Claude Code for VS Code) oder Codex CLI (<code>egmOffice.codexPath</code>; OpenAI oder ein lokales Modell, eingestellt in <code>~/.codex/config.toml</code>). Eine fortgesetzte Aktion behält ihre Engine.</li>
        <li><code>egmOffice.theme</code>: Aussehen des Büros (klassisches Büro, Wald, Raumschiff, Mittelalter-Fantasy, Jahrmarkt, Meeresgrund, Piratenschiff), die Figuren im passenden Kostüm und auch die Berichte auf den Schreibtischen (ein Umschlag im klassischen Büro, ein gefaltetes Blatt, ein Datenpad, eine versiegelte Schriftrolle, ein Eis, eine Muschel mit Perle, ein Bierkrug); <strong>Zufällig</strong> (Standard) wählt bei jedem Öffnen des Panels einen dieser Räume; oder <strong>Kein Thema</strong>: kein Raum, ein Symbol zeigt, was gerade passiert, in der Farbe der Stufe gerahmt, die Fragen rechts davon und das Protokoll in der unteren Hälfte (einen Namen in den Listen anklicken, um seinen Bericht zu lesen).</li>
        <li><code>egmOffice.checkUpdates</code>: sucht einmal täglich im neuesten Release nach einer neueren Version von EGM Office und bietet an, sie zu installieren (<code>EGM Office: Nach Updates suchen</code>, um sofort zu suchen). EGM selbst wird dabei nicht aktualisiert: Ist das für das Projekt oder den Benutzer installierte EGM älter als EGM Office, bietet EGM Office beim Öffnen des Projekts und vor einer Aktion an, sein Installationsprogramm erneut auszuführen (<em>Aktualisieren</em>, <em>Später</em> oder <em>Für diese Version nicht mehr fragen</em>).</li>
        <li><code>egmOffice.language</code> (Sprache des Austauschs und der Ergebnisse, oder „Bei jeder Aktion fragen“), <code>egmOffice.maxParallel</code>, <code>egmOffice.goldfishModel</code> (über <code>#egmGoldfish</code> gestartete Goldfische), <code>egmOffice.copilotPath</code>, <code>egmOffice.fontSize</code> (Textgröße des Büros, 9 bis 24 px; die Animation behält ihre Größe).</li>
        <li>EGM-Ergebnisse: im Projekt, wie im klassischen Modus. Arbeitsdateien (Anfragen, Antworten der Goldfische, Protokoll): <code>.egm-office/</code>, in git zu ignorieren.</li>
        <li>Jeder Goldfisch verbraucht eine Modellanfrage (Copilot, Claude Code oder Codex): 7 für ein Brainstorming, etwa zehn für eine vollständige Prüfung. Die Demo verbraucht keine.</li>
      </ul>`,
    },
  };

  /** "auto" (or anything unknown) follows the editor's language, English when it is none of ours. */
  function resolveLanguage(setting, editorLanguage) {
    if (LANGUAGES.includes(setting)) return setting;
    const base = String(editorLanguage || '').toLowerCase().split('-')[0];
    return LANGUAGES.includes(base) ? base : 'en';
  }

  /** Text of `key` in `lang` (English, then the key itself, when missing), `{name}` filled from `vars`. */
  function translate(lang, key, vars) {
    const table = STRINGS[lang] || STRINGS.en;
    const text = table[key] ?? STRINGS.en[key] ?? key;
    return vars ? text.replace(/\{(\w+)\}/g, (all, name) => (name in vars ? String(vars[name]) : all)) : text;
  }

  /** Plural form of `key` (`key_one` or `key_other`) for `count`, with `{n}` and `vars` filled. */
  function plural(lang, key, count, vars) {
    const form = new Intl.PluralRules(LOCALES[lang] || 'en').select(count) === 'one' ? 'one' : 'other';
    return translate(lang, `${key}_${form}`, { n: count, count, ...vars });
  }

  /** A translator bound to one language: t(key, vars), t.n(key, count, vars), t.lang, t.locale. */
  function translator(lang) {
    const t = (key, vars) => translate(lang, key, vars);
    t.n = (key, count, vars) => plural(lang, key, count, vars);
    t.lang = lang;
    t.locale = LOCALES[lang] || 'en-GB';
    return t;
  }

  const api = { LANGUAGES, LOCALES, STRINGS, resolveLanguage, translate, plural, translator };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.EGMI18n = api;
}(typeof window !== 'undefined' ? window : globalThis));
