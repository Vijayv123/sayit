const $ = id => document.getElementById(id);
const T = $('text');
const demo = location.protocol === 'file:'; // preview without a server
let ideas = [], on = false, rec = null, editing = null, busy = false;
let key = localStorage.getItem('appKey') || '';
const say = m => ($('status').textContent = m);

const prompts = ['A feature you wish existed?', 'Which bug has a fix brewing?', 'What would make users smile?', 'What should future you try first?'];
$('prompt').textContent = prompts[Math.floor(Math.random() * prompts.length)];
T.value = localStorage.getItem('draft') || '';
const draft = () => localStorage.setItem('draft', T.value);
T.oninput = draft;

async function api(method, url, body) {
  if (demo) {
    let a = JSON.parse(localStorage.getItem('demo') || '[]');
    const id = Number(url.split('/')[2]);
    if (method === 'GET') return a;
    if (method === 'POST') a.unshift({ ...body, id: Date.now(), created_at: Date.now() });
    if (method === 'PUT') a = a.map(i => (i.id === id ? { ...i, ...body } : i));
    if (method === 'DELETE') a = a.filter(i => i.id !== id);
    return localStorage.setItem('demo', JSON.stringify(a));
  }
  const res = await fetch(url.slice(1), {
    method,
    headers: { 'Content-Type': 'application/json', 'x-app-key': key },
    body: body && JSON.stringify(body)
  });
  if (res.status === 401) {
    key = prompt('Enter your app password') || '';
    localStorage.setItem('appKey', key);
    if (key) return api(method, url, body);
  }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Request failed');
  return res.json();
}

async function load() {
  try { ideas = await api('GET', '/api/ideas'); render(); }
  catch (e) { say('Couldn’t load ideas: ' + e.message); }
}
async function change(method, id, body) {
  try { await api(method, '/api/ideas/' + id, body); editing = null; await load(); }
  catch (e) { say('Not saved: ' + e.message); }
}
async function save() {
  const text = T.value.trim();
  if (!text || busy) return;
  busy = true;
  try {
    await api('POST', '/api/ideas', { text, project: $('project').value.trim(), done: false });
    T.value = ''; draft(); say(demo ? 'Saved in this browser (preview).' : 'Saved to your database.');
    await load();
  } catch (e) { say('Not saved, your words are still here: ' + e.message); }
  busy = false;
}

let playing = null; // button that is currently reading
function stopReading() {
  if (playing) playing.textContent = 'Listen';
  playing = null;
  window.speechSynthesis?.cancel();
}
function listen(text, b) {
  if (!window.speechSynthesis) return say('This browser can’t read aloud.');
  if (on) return say('Stop recording first.');
  const same = playing === b;
  stopReading();
  if (same) return;
  playing = b; b.textContent = 'Stop';
  // short chunks: Chrome can cut off long speech
  const parts = text.match(/[^.!?\n]{1,180}([.!?\n]+|\s|$)/g) || [text];
  parts.forEach((part, n) => {
    const u = new SpeechSynthesisUtterance(part);
    u.lang = navigator.language || 'en-IN';
    if (n === parts.length - 1) u.onend = () => { if (playing === b) stopReading(); };
    speechSynthesis.speak(u);
  });
}

function node(tag, text, cls) {
  const e = document.createElement(tag);
  e.textContent = text; if (cls) e.className = cls;
  return e;
}
function button(label, fn) { const b = node('button', label); b.onclick = () => fn(b); return b; }
function card(i) {
  const color = 'c' + ([...i.project].reduce((n, c) => n + c.charCodeAt(0), 0) % 5);
  const a = node('article', '', color + (i.done ? ' done' : ''));
  const p = node('p', i.text), row = node('div', '', 'row');
  row.append(
    button('Listen', b => listen(i.text, b)),
    button(i.done ? 'Reopen' : 'Done', () => change('PUT', i.id, { ...i, done: !i.done })),
    button('Copy', async b => { try { await navigator.clipboard.writeText(i.text); b.textContent = 'Copied'; } catch { say('Copy was blocked.'); } }),
    button('Edit', () => {
      if (editing) return;
      editing = i.id;
      const t = node('textarea', ''); t.value = i.text; p.replaceWith(t);
      row.replaceChildren(
        button('Save changes', () => change('PUT', i.id, { ...i, text: t.value })),
        button('Cancel', () => { editing = null; render(); }));
    }),
    button('Delete', b => { if (b.dataset.sure) change('DELETE', i.id); else { b.dataset.sure = 1; b.textContent = 'Tap again'; } }));
  const when = new Date(Number(i.created_at)).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  a.append(node('small', [i.project, when].filter(Boolean).join(', ')), p, row);
  return a;
}
function render() {
  if (editing) return;
  stopReading();
  const q = $('search').value.toLowerCase();
  const shown = ideas.filter(i => (i.text + ' ' + i.project).toLowerCase().includes(q));
  $('projects').replaceChildren(...[...new Set(ideas.map(i => i.project).filter(Boolean))].map(n => new Option(n)));
  $('count').textContent = `Your idea wall (${ideas.length})`;
  $('wall').replaceChildren(...shown.map(card));
  if (!shown.length) $('wall').textContent = ideas.length ? 'No ideas match.' : 'Your wall is empty. Tap the orb and fill the first note.';
}

function setOn(state) {
  on = state; T.readOnly = state; $('save').disabled = state;
  $('mic').classList.toggle('on', state);
  $('mic').setAttribute('aria-pressed', state);
  $('label').textContent = state ? 'Stop' : 'Speak';
}
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
function toggle() {
  if (!Speech) { T.focus(); return say('Voice isn’t supported here. Use your keyboard’s mic key.'); }
  if (on) return rec.stop();
  stopReading();
  rec = new Speech();
  rec.continuous = true; rec.interimResults = true; rec.lang = $('lang').value;
  const base = T.value.trim();
  let failed = false;
  rec.onresult = e => {
    let done = '', live = '';
    for (const r of e.results) r.isFinal ? (done += r[0].transcript + ' ') : (live += r[0].transcript);
    T.value = (base + ' ' + done).trim(); $('partial').textContent = live; draft();
  };
  rec.onerror = e => { failed = true; say('Mic problem: ' + e.error); };
  rec.onend = () => { setOn(false); $('partial').textContent = ''; if (!failed) { T.focus(); say('Check or edit the text, then press Save idea.'); } };
  rec.start(); setOn(true); say('Listening. Tap again to stop.');
}

$('mic').onclick = toggle;
$('save').onclick = save;
$('lang').value = localStorage.getItem('lang') || 'en-IN';
$('lang').onchange = () => localStorage.setItem('lang', $('lang').value);
$('search').oninput = render;
document.onkeydown = e => { if (e.ctrlKey && e.key.toLowerCase() === 'm') { e.preventDefault(); toggle(); } };
$('export').onclick = () => {
  const text = ideas.map(i => `- ${i.project ? '[' + i.project + '] ' : ''}${i.text}`).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  a.download = 'ideas.md'; a.click();
};
load();
