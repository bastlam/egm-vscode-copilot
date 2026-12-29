'use strict';
// The page that shows the QR code, then the six digits to compare: its HTML, for a webview. The link
// itself never goes to the page as text, only drawn; « copy » is asked of the extension.

const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** `t`: translator; `lang`: of the page; `nonce`: for its style and script, the only ones allowed. */
function pairingHtml({ t, lang, nonce }) {
  const text = (key) => escape(t(`companion.page.${key}`));
  return `<!doctype html>
<html lang="${escape(lang)}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'">
<title>${text('title')}</title>
<style nonce="${nonce}">
  body { max-width: 34rem; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; }
  h1 { font-size: 1.4em; font-weight: 600; }
  section[hidden] { display: none; }
  #qr svg { display: block; width: min(20rem, 100%); margin: 1rem 0; }
  #digits { font-size: 3em; font-weight: 600; letter-spacing: .08em; margin: .5rem 0; font-variant-numeric: tabular-nums; }
  .note { color: var(--vscode-descriptionForeground); }
  .warning { border-left: 3px solid var(--vscode-editorWarning-foreground); padding-left: .75rem; }
  button { font: inherit; padding: .4em 1em; margin: 0 .5em .5em 0; cursor: pointer; border: 1px solid var(--vscode-button-border, transparent); border-radius: 2px; color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); }
  button.primary { color: var(--vscode-button-foreground); background: var(--vscode-button-background); }
  button:focus-visible { outline: 2px solid var(--vscode-focusBorder); outline-offset: 2px; }
</style>
</head>
<body>
<h1>${text('title')}</h1>
<section id="wait"><p role="status">${text('wait')}</p></section>
<section id="scan" hidden>
  <p>${text('scan')}</p>
  <div id="qr" role="img" aria-label="${text('qrLabel')}"></div>
  <p><button id="copy">${text('copy')}</button> <span id="left" class="note"></span></p>
  <p class="note">${text('scanNote')}</p>
</section>
<section id="compare" hidden>
  <p id="question"></p>
  <p id="digits"></p>
  <p>${text('rights')}</p>
  <p id="previous" class="warning" hidden></p>
  <p><button id="no">${text('no')}</button><button id="yes">${text('yes')}</button></p>
</section>
<section id="end" hidden><p id="said" role="status"></p></section>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const $ = (id) => document.getElementById(id);
  const only = (id) => { for (const one of document.querySelectorAll('section')) one.hidden = one.id !== id; };
  let timer;
  addEventListener('message', ({ data }) => {
    clearInterval(timer);
    if (data.type === 'scan') {
      $('qr').innerHTML = data.svg;
      const count = () => {
        const s = Math.max(0, Math.round((data.until - Date.now()) / 1000));
        $('left').textContent = data.left.replace('{time}', Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'));
      };
      count();
      timer = setInterval(count, 1000);
      only('scan');
    }
    if (data.type === 'compare') {
      $('qr').textContent = '';
      $('question').textContent = data.question;
      $('digits').textContent = data.code.slice(0, 3) + ' ' + data.code.slice(3);
      $('previous').textContent = data.previous || '';
      $('previous').hidden = !data.previous;
      only('compare');
      $('no').focus(); // refusing is what a reflex does
    }
    if (data.type === 'end') {
      $('qr').textContent = '';
      $('said').textContent = data.text;
      only('end');
    }
  });
  $('copy').onclick = () => vscode.postMessage({ type: 'copy' });
  $('no').onclick = () => vscode.postMessage({ type: 'no' });
  $('yes').onclick = () => vscode.postMessage({ type: 'yes' });
  vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
}

module.exports = { pairingHtml };
