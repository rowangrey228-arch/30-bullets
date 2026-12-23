// The box, the bullets and everything between them. This file knows nothing
// about the 3D background. It only announces what it is doing, so that the
// background can react: <html data-tool> is "idle", "working" or "done".
import settings from '../settings.js';
import { askForSummary, notArrived, Problem } from './ask.js';
import { fill } from './words.js';

const { words } = settings;
const find = (id) => document.getElementById(id);

// Two taps closer together than this many milliseconds are a double tap.
const DOUBLE_TAP = 600;

export function startTool() {
  const form = find('ask');
  const box = find('input');
  const go = find('go');
  const picker = find('pdf');
  let chosenPdf = null;
  let working = null;
  let shown = null;
  let pressed = -Infinity; // when a button last changed what the form shows

  // A double tap counts once. Its second half would hit what the first has just put there:
  // "Stop", "Get 30 bullets" or, on a narrow phone, "Choose a PDF".
  form.querySelector('.actions').addEventListener('click', (event) => {
    if (performance.now() - pressed > DOUBLE_TAP) return;
    event.preventDefault();
    event.stopPropagation();
  }, { capture: true });

  // A key that is held down counts once, too, except for new lines in the box.
  find('tool').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.repeat && event.target !== box) event.preventDefault();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    pressed = performance.now();
    if (working) working.abort();
    else summarize();
  });

  box.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    // In a text, Enter starts a new line. With a link in the box, it means go.
    const isLink = /^\s*(https?:\/\/)?[^\s.]+\.\S+\s*$/i.test(box.value);
    if (event.ctrlKey || event.metaKey || (isLink && !event.shiftKey)) {
      event.preventDefault();
      // Enter never stops the work, and one that is held down doesn't start it again and again.
      if (!working && !event.repeat) form.requestSubmit();
    }
  });

  picker.addEventListener('change', () => choosePdf(picker.files[0]));
  find('remove-pdf').addEventListener('click', () => {
    choosePdf(null);
    box.focus();
  });
  // A PDF can be dropped anywhere on the panel. Text and links go into the box, and the browser does that by itself.
  form.addEventListener('dragover', (event) => {
    if (event.target !== box || event.dataTransfer.types.includes('Files')) event.preventDefault();
  });
  form.addEventListener('drop', (event) => {
    const [file] = event.dataTransfer.files;
    if (!file) return;
    event.preventDefault(); // Otherwise the browser opens the file, and in some browsers this page is gone.
    if (!working) choosePdf(file);
  });

  find('copy').addEventListener('click', copy);
  // Text copied by hand leaves the light colors of this page behind. On white paper, nobody could read them.
  find('summary').addEventListener('copy', (event) => {
    const marked = getSelection().toString();
    if (!marked) return;
    event.preventDefault();
    event.clipboardData.setData('text/plain', marked);
  });
  find('again').addEventListener('click', () => {
    pressed = performance.now();
    setState('idle');
    find('summary').hidden = true;
    box.value = '';
    choosePdf(null);
    find('tool').scrollIntoView();
    box.focus({ preventScroll: true });
  });

  function choosePdf(file) {
    const wasInUse = document.activeElement === picker;
    chosenPdf = file ?? null;
    if (!file) picker.value = '';
    box.hidden = Boolean(file);
    find('pick').hidden = Boolean(file);
    find('chosen').hidden = !file;
    find('chosen-name').textContent = file ? fill(words.pdfReady, { name: file.name }) : '';
    showProblem('');
    // The picker is hidden now. So the keyboard goes on to the next button, which also reads out the name of the file.
    if (file && wasInUse) go.focus();
  }

  async function summarize() {
    working = new AbortController();
    const { signal } = working;
    setState('working');
    showProblem('');
    showStage('reading');
    go.textContent = words.stop;
    try {
      const request = chosenPdf ? await unlessStopped(readPdfFile(chosenPdf, signal), signal) : { input: box.value };
      const result = await askForSummary(request, { signal, onStage: showStage });
      finish('done');
      show(result);
    } catch (error) {
      finish('idle');
      if (error.name !== 'AbortError') explain(error);
    }
  }

  /** Puts the button and the words below it back. This comes first, because it moves what is shown next. */
  function finish(state) {
    working = null;
    showStage(null);
    go.textContent = words.button;
    setState(state);
  }

  function explain(error) {
    if (!(error instanceof Problem)) console.error(error);
    const { message, forOwner, pasteInstead } = error instanceof Problem ? error : new Problem('unknown');
    if (pasteInstead) {
      choosePdf(null);
      // Select what's in the box, so pasting the text replaces the link.
      box.focus({ preventScroll: true });
      box.select();
    }
    showProblem(message, forOwner);
  }

  function show(result) {
    shown = result;
    find('summary-title').textContent = result.title;
    find('bullets').replaceChildren(...result.bullets.map((bullet) => {
      const item = document.createElement('li');
      item.textContent = bullet;
      return item;
    }));

    const notes = [
      result.note,
      !result.complete && fill(words.wrongCount, { count: result.bullets.length }),
      result.skippedPages > 0 && fill(words.skippedPages, { count: result.skippedPages }),
    ].filter(Boolean);
    find('note').hidden = notes.length === 0;
    find('note').textContent = notes.join(' ');

    find('source').replaceChildren(sourceLabel(result.source));
    find('copy').textContent = words.copy;
    find('summary').hidden = false;
    find('summary').scrollTop = 0; // The browser remembers how far the last list was scrolled.
    find('summary-title').focus({ preventScroll: true });
    find('summary').scrollIntoView({ block: 'start' });
  }

  async function copy() {
    const { title, bullets, source } = shown;
    const list = bullets.map((bullet) => `- ${bullet}`).join('\n');
    const parts = [title, list, find('note').textContent, source.url ?? source.name];
    let copied = true;
    try {
      await navigator.clipboard.writeText(parts.filter(Boolean).join('\n\n'));
    } catch {
      // Some browsers refuse this, such as those inside other apps. The old way often still works there:
      // mark the text and copy what is marked. If not, the visitor finds it marked and can do the rest.
      const panel = find('summary');
      getSelection().setBaseAndExtent(panel, 0, panel.querySelector('footer'), 0);
      copied = document.execCommand('copy');
    }
    find('copy').textContent = copied ? words.copied : words.copyFailed;
    if (copied) setTimeout(() => { find('copy').textContent = words.copy; }, 2000);
  }
}

function sourceLabel({ url, name }) {
  if (!url) return document.createTextNode(name ?? words.pastedText);
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = new URL(url).hostname.replace(/^www\./, '');
  return link;
}

async function readPdfFile(file, signal) {
  // This part of the site only loads now. It is gone if the site was updated while the page was open.
  const { readPdfFile: read } = await import('./pdf.js').catch(() => { throw notArrived('not_loaded'); });
  const { title, text, skippedPages } = await read(file, signal);
  return { input: text, file: { name: file.name, title, skippedPages } };
}

/** Waits for some work, but no longer than until the visitor presses "Stop". */
function unlessStopped(work, signal) {
  return Promise.race([work, new Promise((_, stop) => {
    signal.addEventListener('abort', () => stop(signal.reason));
  })]);
}

function setState(state) {
  document.documentElement.dataset.tool = state;
}

function showStage(stage) {
  find('status').textContent = stage ? words[stage] : '';
  if (stage) find('status').scrollIntoView({ block: 'nearest' });
}

function showProblem(message, forOwner) {
  const problem = find('problem');
  problem.textContent = message;
  if (forOwner) {
    const note = document.createElement('span');
    note.className = 'for-owner';
    note.textContent = forOwner;
    problem.append(note);
  }
  // On a small screen the panel scrolls, and the message could be out of sight.
  if (message) problem.scrollIntoView({ block: 'nearest' });
}
