// The phone's screens: one at a time, drawn from the state of phone.js and from where the person is.
// First of all, the QR code's secret leaves the address bar and the history.
const given = location.hash.startsWith('#p=') ? location.href : undefined;
if (location.hash) history.replaceState(null, '', location.pathname);

const { createPhone } = await import('./phone.js');
const { openStore } = await import('./store.js');
const { languageOf, translator } = await import('./texts.js');

const lang = languageOf(navigator.languages ?? [navigator.language]);
const t = translator(lang);
document.documentElement.lang = lang;
const $ = (selector) => document.querySelector(selector);

/** An element: `make('p', { class: 'muted' }, 'text', child…)`. Texts are never read as HTML. */
function make(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name === 'onclick') element.onclick = value;
    else if (value !== undefined && value !== false) element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children.filter((child) => child !== undefined && child !== false));
  return element;
}
const button = (text, onclick, kind) => make('button', { onclick, class: kind }, text);
const title = (text) => make('h2', { tabindex: '-1' }, text);
const muted = (text) => make('p', { class: 'muted' }, text);

// --- Only one page speaks ---

let held = false;
/** Whether this page may speak. `steal`: the other page steps back, and is told. */
function hold(steal, onLost) {
  if (held) return Promise.resolve(true);
  return new Promise((resolve) => {
    navigator.locks.request('egm-companion', steal ? { steal: true } : { ifAvailable: true }, (lock) => {
      held = !!lock;
      resolve(held);
      return lock ? new Promise(() => {}) : undefined; // until the page closes, or it is stolen
    }).catch(() => { if (held) { held = false; onLost(); } });
  });
}

// --- Screens ---

const phone = createPhone({ api: new URL('api/1/', location.href).href, store: openStore(), hold, onChange: draw });
let place = given ? { at: 'join', address: given } : { at: 'home' };
let leave; // what the screen shown has to stop: the camera
const go = (next) => { place = next; draw(); };

const screens = {
  welcome: ({ notice }) => [
    title(t('welcome.title')),
    notice && make('div', { class: 'card', role: 'status' }, t(`notice.${notice}`)),
    make('p', {}, t('welcome.how')),
    muted(t('welcome.private')),
    make('div', { class: 'push' }),
    button(t('welcome.scan'), () => go({ at: 'scan' }), 'primary'),
    button(t('welcome.paste'), () => go({ at: 'paste' })),
  ],

  scan() {
    const said = muted(t('scan.aim'));
    const video = make('video', { playsinline: true, muted: true, 'aria-label': t('scan.title') });
    scan(video, (key) => { said.textContent = t(key); video.hidden = true; });
    return [title(t('scan.title')), video, said, make('div', { class: 'push' }), button(t('welcome.paste'), () => go({ at: 'paste' }))];
  },

  paste() {
    const field = make('textarea', { rows: 4, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go' });
    const said = make('p', { role: 'alert' });
    return [
      title(t('paste.title')),
      make('label', {}, t('paste.label'), field),
      said,
      make('div', { class: 'push' }),
      button(t('paste.go'), () => {
        try { phone.readAddress(field.value); go({ at: 'join', address: field.value }); } catch (error) { said.textContent = t(`paste.${['version', 'server'].includes(error.code) ? error.code : 'format'}`); }
      }, 'primary'),
    ];
  },

  join({ link }) {
    let wrong;
    try { phone.readAddress(place.address); } catch (error) { wrong = ['version', 'server'].includes(error.code) ? error.code : 'format'; }
    if (wrong) return [title(t('failed.title')), make('div', { class: 'card bad' }, t(`paste.${wrong}`)), make('div', { class: 'push' }), button(t('close'), () => go({ at: 'home' }))];
    const field = make('input', { maxlength: 60, autocomplete: 'off', enterkeyhint: 'go' });
    field.value = place.name ?? t('join.phone');
    if (place.name === undefined) modelName().then((name) => { if (name && field.value === t('join.phone')) field.value = name; });
    return [
      title(t('join.title')),
      link && make('div', { class: 'card wait' }, t('join.replace', { project: link.project })),
      make('label', {}, t('join.name'), field),
      muted(t('welcome.private')),
      make('div', { class: 'push' }),
      button(t('join.go'), () => {
        const { address } = place;
        place = { at: 'home' }; // the secret is kept nowhere else
        phone.pair(address, field.value.trim() || t('join.phone'));
      }, 'primary'),
      button(t('cancel'), () => go({ at: 'home' })),
    ];
  },

  joining: () => [title(t('joining')), make('div', { class: 'push' }), button(t('cancel'), () => phone.cancel())],

  code: ({ pairing: { code } }) => [
    title(t('code.title')),
    make('p', { id: 'digits', 'aria-label': [...code].join(' ') }, `${code.slice(0, 3)} ${code.slice(3)}`),
    make('p', {}, t('code.how')),
    make('p', { class: 'muted', role: 'status' }, t('code.wait')),
    make('div', { class: 'push' }),
    button(t('cancel'), () => phone.cancel()),
  ],

  failed: ({ pairing: { error }, link }) => [
    title(t('failed.title')),
    make('div', { class: 'card bad', role: 'alert' }, t(`failed.${{ busy: 'unreachable', full: 'unreachable', absent: 'unreachable', refused: 'expired' }[error] ?? (['used', 'expired', 'declined', 'unreachable', 'unsupported'].includes(error) ? error : 'error')}`)),
    link && make('p', {}, t('failed.kept', { project: link.project })),
    make('div', { class: 'push' }),
    button(t('close'), () => phone.cancel(), 'primary'),
  ],

  follow({ link: { project }, connection = 'connecting', seen }) {
    const card = connection === 'open' ? '' : ['connecting', 'elsewhere'].includes(connection) ? ' wait' : ' bad';
    return [
      make('div', { class: `card${card}`, role: 'status' },
        title(t(`${connection}.title`, { project })),
        connection !== 'connecting' && make('p', {}, t(`${connection}.how`)),
        !['open', 'connecting', 'elsewhere'].includes(connection) && seen && make('p', {}, t('seen', { time: timeOf(seen) }))),
      connection === 'elsewhere' && button(t('elsewhere.here'), () => phone.useHere(), 'primary'),
      connection === 'version' && button(t('version.go'), () => location.reload(), 'primary'),
      make('div', { class: 'push' }),
      button(t('end'), () => go({ at: 'end' }), 'danger'),
    ];
  },

  end: ({ link: { project }, connection }) => [
    title(t('end.title')),
    make('p', {}, t('end.how', { project })),
    connection !== 'open' && make('div', { class: 'card wait' }, t('end.offline')),
    make('div', { class: 'push' }),
    button(t('end.go'), async () => { go({ at: 'ending' }); try { await phone.end(); } finally { go({ at: 'home' }); } }, 'danger'),
    button(t('cancel'), () => go({ at: 'home' })),
  ],

  ending: () => [title(t('ending'))],
};

function screenOf({ link, pairing }) {
  if (pairing) return { joining: 'joining', code: 'code', failed: 'failed' }[pairing.step];
  if (place.at === 'end' && !link) return 'welcome';
  if (place.at !== 'home') return place.at;
  return link ? 'follow' : 'welcome';
}

let shown;
function draw() {
  const { state } = phone;
  if (!state.ready) return;
  const name = screenOf(state);
  const { link, connection, pairing, notice } = state;
  // Drawn again only when something changed: what is being typed, or read aloud, is left alone.
  const now = JSON.stringify([name, link, connection, pairing, notice, name === 'join' && place.address]);
  if (now === shown?.now) return;
  const moved = name !== shown?.name;
  shown = { now, name };
  leave?.();
  leave = undefined;
  $('main').replaceChildren(...screens[name](state).filter(Boolean));
  if (moved) { scrollTo(0, 0); $('main h2')?.focus(); }

  const following = ['follow', 'end', 'ending'].includes(name);
  $('#title').textContent = following && link ? link.project : 'EGM Office';
  $('#back').hidden = !['scan', 'paste'].includes(name);
  const pill = $('#pill');
  pill.hidden = !following || !link || connection === 'elsewhere';
  const kind = connection === 'open' ? 'open' : connection === 'connecting' ? 'wait' : 'off';
  pill.className = { open: 'ok', wait: '', off: 'bad' }[kind];
  pill.textContent = t(`pill.${kind}`);
}

function timeOf(at) {
  const date = new Date(at);
  const today = date.toDateString() === new Date().toDateString();
  return new Intl.DateTimeFormat(lang, today ? { timeStyle: 'short' } : { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

/** « Pixel 8 », when the browser tells it. */
async function modelName() {
  try { return (await navigator.userAgentData.getHighEntropyValues(['model'])).model; } catch { return undefined; }
}

/** Reads the camera until a QR code of the companion appears. */
async function scan(video, fail) {
  let stopped = false;
  let stream;
  leave = () => { stopped = true; for (const track of stream?.getTracks() ?? []) track.stop(); };
  try {
    if (!(await globalThis.BarcodeDetector?.getSupportedFormats())?.includes('qr_code')) { fail('scan.none'); return; }
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    if (stopped) { leaveCamera(stream); return; }
    video.srcObject = stream;
    await video.play();
  } catch { if (!stopped) fail('scan.denied'); return; }
  const detector = new BarcodeDetector({ formats: ['qr_code'] });
  while (!stopped) {
    const codes = await detector.detect(video).catch(() => []);
    if (stopped) return;
    for (const { rawValue } of codes) {
      if (!rawValue.includes('#p=')) continue;
      go({ at: 'join', address: rawValue });
      return;
    }
    await new Promise((next) => setTimeout(next, 150));
  }
}
const leaveCamera = (stream) => { for (const track of stream.getTracks()) track.stop(); };

// --- Start ---

$('#back').setAttribute('aria-label', t('back'));
$('#back').onclick = () => go({ at: 'home' });
// A link opened while the page is already there: from the camera, for instance.
addEventListener('hashchange', () => {
  if (!location.hash.startsWith('#p=')) return;
  const address = location.href;
  history.replaceState(null, '', location.pathname);
  phone.cancel();
  go({ at: 'join', address });
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) phone.wake(); });
addEventListener('online', () => phone.wake());

if (!isSecureContext || !navigator.locks || !globalThis.indexedDB) {
  $('main').replaceChildren(make('div', { class: 'card bad' }, t('unsupported')));
} else {
  await phone.start();
  navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
}
