# Plan

A short plan for building the site in `BUILD.md`. Choices and their reasons are in `DECISIONS.md`.

## Shape

```
visitor → page (src/) → POST /api/summarize → server/handler.js
                                                 ├─ server/limits.js     daily limits
                                                 ├─ server/reader/       input → plain text
                                                 └─ server/writer/       plain text → 30 bullets (Claude)
```

- `settings.js` holds everything the owner may change. The page and the server both read it.
- `SUMMARIZER.md` is sent to Claude word for word as the system prompt.
- The page works without the 3D background. The background only listens to the tool.

## Order

1. Summarizer first: Reader and Writer in parallel, then joined behind a plain page, tested and pushed.
2. Quality test in parallel with the design: one subagent follows `SUMMARIZER.md` on real text, the Fact-checker grades every bullet.
3. Designer: clouds, dive, change, galaxy, frosted panel.
4. Tester tries to break all of it. Fix, then test again until clean.
5. README, final checks, push.

## Contracts

**`readSource(input, options)`** in `server/reader/index.js`

```js
readSource(input, {
  signal,       // AbortSignal
  dispatcher,   // only for tests: another way to reach the internet
}) → Promise<{
  kind,         // 'text' | 'article' | 'wikipedia' | 'pdf' | 'document'
  title,        // string or null
  author,       // who wrote an article, only if the page says so, otherwise null
  published,    // its date as 'YYYY-MM-DD', only if the page says so, otherwise null
  text,         // plain text, never shortened
  url,          // the real page after all redirects, or null for pasted text
  skippedPages, // for PDFs: how many pages had no text to read, otherwise 0
}>
```

Any problem throws `new SiteError(code)` with a code from `words.errors` in `settings.js`.

**`writeSummary(source, options)`** in `server/writer/index.js`

```js
writeSummary({ title, author, published, url, text }, {
  onStage,      // (stage) => void, called with 'writing' or 'checking'
  signal,
}) → Promise<{
  title,        // string
  bullets,      // string[]
  note,         // the text after "Note:", or null
  complete,     // true when there are 30 bullets, or a note explains why not
}>
```

**`POST /api/summarize`** takes `{ "input": string, "file"?: { "name", "title", "skippedPages" } }`. With `file`, `input` is the text of a PDF the visitor chose, already read in their browser, and is never treated as a link. The answer is one JSON object per line:

```
{"type":"stage","stage":"reading"}      also "writing", "checking"
{"type":"ping"}                         keeps slow connections open
{"type":"result","title":…,"bullets":[…],"note":…,"complete":true,"skippedPages":0,"source":{"kind":…,"url":…,"name":…},"left":9}
{"type":"error","code":…,"message":…,"pasteInstead":true}
```

## Testing without keys

`tests/helpers/fake-claude.js` is a small server on this computer that answers like the real Claude, using saved sample replies from `tests/replies/`. `CLAUDE_API_URL` points the site at it. No test ever calls a paid service.
