#!/usr/bin/env node
/*
 * Collects every phrase the app speaks through speakText() and writes audio_phrases.json:
 *   { "p_xxxxxxxx": "text for the TTS engine", ... }
 * generate_uk_audio.py turns each entry into public/audio/<key>.mp3, so the iPad never
 * has to rely on a system Ukrainian voice.
 *
 * Usage:  node tools/collect_phrases.cjs            (writes audio_phrases.json)
 *         node tools/collect_phrases.cjs --check    (fails if the file is out of date)
 * Needs:  npm install jsdom
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(ROOT, 'public', 'index.html');
const OUT_PATH = path.join(ROOT, 'audio_phrases.json');

const html = fs.readFileSync(HTML_PATH, 'utf8');

// ---- 1. Load the app in a fake browser to read its data and helper functions ----
const dom = new JSDOM(html, {
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  url: 'https://localhost/',
  beforeParse(win) {
    const noop = () => {};
    win.fetch = () => Promise.reject(new Error('offline'));
    win.speechSynthesis = { getVoices: () => [], speak: noop, cancel: noop, onvoiceschanged: null };
    win.SpeechSynthesisUtterance = function () {};
    win.Audio = function () { return { play: () => Promise.resolve(), pause: noop, addEventListener: noop }; };
    win.HTMLMediaElement.prototype.play = () => Promise.resolve();
    win.HTMLMediaElement.prototype.pause = noop;
    const ctxProxy = new Proxy({}, { get: (t, k) => (k in t ? t[k] : noop), set: () => true });
    win.HTMLCanvasElement.prototype.getContext = () => ctxProxy;
    win.matchMedia = () => ({ matches: false, addEventListener: noop, addListener: noop });
    win.requestAnimationFrame = noop;
    win.cancelAnimationFrame = noop;
  }
});
const win = dom.window;
const ev = (code) => win.eval(code);

const phraseKey = ev('phraseKey');
const prep = ev('prepareUkSpeechText');
const WORD_BANK = ev('WORD_BANK');
const LESSON_INTROS = ev('LESSON_INTROS');
const L1_STEPS = ev('L1_STEPS');
const SHAPE_META = ev('SHAPE_META');
const QUIZ_QUESTIONS = ev('QUIZ_QUESTIONS');

const phrases = new Set();
const add = (t) => { if (t && String(t).trim()) phrases.add(String(t)); };

// ---- 2. Literal strings passed straight to speakText(...) and to voice-hint helpers ----
const literalPatterns = [
  /speakText\(\s*'([^'$\\]+)'/g,                       // speakText('...')
  /speakText\(\s*`([^`$\\]+)`/g,                       // speakText(`...`)
  /speakText\([^;]*?\?\s*'([^'$\\]+)'\s*:\s*'([^'$\\]+)'\)/g, // speakText(cond ? 'a' : 'b')
  /moveL2\('[xyz]',\s*-?1,\s*'([^']+)'\)/g,
  /tryL3Power\('\w+',\s*'([^']+)'\)/g,
  /\bvoice:\s*'([^'$\\]+)'/g,                          // gravity cards & similar data
  /\bexplain:\s*'([^'$\\]+)'/g,
  /\bokMsg:\s*'([^'$\\]+)'/g,
  /\bq:\s*'([^'$\\]+)'/g,
];
for (const re of literalPatterns) {
  for (const m of html.matchAll(re)) { add(m[1]); if (m[2]) add(m[2]); }
}
// tab intros & L1 hints are plain string lists inside functions
for (const m of html.matchAll(/(?:reading|studio):\s*'([^']+)'/g)) add(m[1]);
const hintsBlock = html.match(/const hints = \[([\s\S]*?)\];/);
if (hintsBlock) for (const m of hintsBlock[1].matchAll(/'([^']+)'/g)) add('Майже! ' + m[1]);

// ---- 3. Phrases built from app data (templates) ----
LESSON_INTROS.forEach(add);
for (const w of WORD_BANK) {
  // Reading game "find the picture"
  add(`Молодець! Це ${w.word}!`);
  add(`Майже! Тут написано ${w.syls.join(' ')}, ${w.word}!`);
  if (w.syls.length >= 2) {
    // Reading game "build the word from syllables"
    add(`${w.syls.join('... ')}. ${w.word}!`);
    add(`Збери слово: ${w.word}!`);
    add(`Супер! Вийшло слово ${w.word}!`);
    for (const syl of w.syls) {
      add(syl);
      add(`Спробуй інший склад! Перший звук — ${syl[0]}!`);
    }
  }
}
// Lesson 1 order game
for (let i = 0; i < L1_STEPS.length - 1; i++) add(`Вірно! ${L1_STEPS[i].plain}! Що йде на кроці ${i + 2}?`);
// Workshop "read the shape" game
for (const meta of SHAPE_META) {
  add(`Молодець! Ти правильно прочитав слово ${meta.name}! Додаємо на стіл!`);
  add(`Це ${meta.name}! А на екрані написано інше слово — спробуй прочитати ще раз або натисни підказку!`);
}
// Workshop missions completed at once (every combination, in the app's order)
const missions = ['🗼 Вежа', '🏠 Дім', '🚀 Ракета', '🔑 Брелок'];
for (let mask = 1; mask < 16; mask++) {
  const done = missions.filter((_, i) => mask & (1 << i));
  add(`Молодець! Ти виконав завдання: ${done.join(', ')}!`);
}
// Exam answer options and final score
for (const q of QUIZ_QUESTIONS) for (const opt of q.opts || q.options || []) add(opt.plain);
// Exam: question numbers, option letters, hints after a mistake, admission messages
for (let n = 1; n <= 12; n++) add(`Питання ${n}.`);
for (const l of ['А', 'Б', 'В']) add(`Варіант ${l}.`);
for (let n = 1; n <= 5; n++) {
  add(`Майже! Цю тему ми вивчали в уроці ${n}. Повтори його — і все вийде!`);
  add(`Залишилось уроків: ${n}.`);
}
add('Екзамен поки закритий!');
for (let n = 1; n <= 7; n++) add(`Ще потрібно зірок: ${n}.`);
for (let score = 0; score <= 12; score++) {
  add(`Вітаю! Ти склав екзамен на ${score} із 12! Ти справжній юний 3D-інженер!`);
  add(`Ти набрав ${score} із 12. Молодець за старання! Спробуй ще раз і забереш дві зірки!`);
}

// ---- 4. Write key -> TTS text ----
const out = {};
for (const t of [...phrases].sort()) {
  // ALL-CAPS words (КУБ, СЛАЙСЕР, single syllables like МО) are lower-cased for the TTS
  // engine, otherwise it may spell them letter by letter like abbreviations.
  const clean = prep(t).replace(/(?<!\p{L})[\p{Lu}ʼ']{2,}(?!\p{L})/gu, w => w.toLowerCase());
  if (!clean) continue;
  out[phraseKey(t)] = clean;
}
const json = JSON.stringify(out, null, 1) + '\n';
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT_PATH) ? fs.readFileSync(OUT_PATH, 'utf8') : '';
  if (cur !== json) { console.error('audio_phrases.json is out of date: run node tools/collect_phrases.cjs'); process.exit(1); }
  console.log(`audio_phrases.json is up to date (${Object.keys(out).length} phrases)`);
} else {
  fs.writeFileSync(OUT_PATH, json);
  console.log(`Wrote ${Object.keys(out).length} phrases to audio_phrases.json`);
}
process.exit(0);
