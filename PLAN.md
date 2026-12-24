# Plan

This was the plan for building the site in `BUILD.md`. It now describes how the parts fit together. Choices and their reasons are in `DECISIONS.md`.

## Shape

```
visitor → page (src/) → POST /api/summarize → server/handler.js
                                                 ├─ server/reader/       input → plain text
                                                 └─ server/writer/       plain text → 30 bullets (Claude)
```

- `settings.js` holds everything the owner may change. The page and the server both read it. Fonts it names that don't come with the site are fetched from Google Fonts (`scripts/other-fonts.js`).
- `SUMMARIZER.md` is sent to Claude word for word as the system prompt.
- The tool, which is the box and the bullets, works without the 3D picture and knows nothing about it.
- The same handler runs everywhere: on Vercel through `api/summarize.js`, on this computer through `vite.config.js` (`npm run dev`) and `scripts/serve.js` (`npm start`).

## The page

`index.html` holds the page. The build fills in its words, colors and fonts from `settings.js`. Then `src/main.js` starts the tool and picks one of two ways to show the page:

- **Journey**, if the device has 3D and the visitor hasn't switched off animations. The scroll wheel flies the camera, and the page itself doesn't scroll.
- **Still**, for everyone else, and whenever the 3D picture fails. It is a normal page that scrolls, over a still picture of the galaxy.

| In `src/` | What it does |
|---|---|
| `tool.js` | The box, the bullets and everything between them. |
| `ask.js` | Sends the input to the server and follows the answer. |
| `pdf.js` | Reads a PDF on the visitor's own device. It shares `shared/pdf-lines.js` with the server, so both read a PDF the same way. |
| `words.js` | Fills the blanks in words such as "Ready: {name}". |
| `device.js` | What the device can do and what the visitor wants. `?quality=` in the address is for checking and forces one picture. Whoever has switched off animations still gets the still one. |
| `quality.js` | Three levels of how finely the 3D picture is drawn: low, medium and high. It guesses one from the graphics card, then measures the real speed and changes it. |
| `zoom.js` | Turns the wheel, trackpad, swipes and keys into one number, the depth: 0 is the title, 1 is the tool, and a bit more flies on past it. |
| `journey.js` | Joins these for every frame: it takes the depth, has the picture drawn, and fades the title and the tool. |
| `still.js` | Draws the galaxy once, with the 3D picture if the device can, otherwise with a simple brush. |
| `scene/` | The 3D picture. `index.js` starts it, and `painted-galaxy.js` is the simple brush. |

`tool.js` writes its state on the page as `data-tool`: `idle`, `working` or `done`. `journey.js` and `style.css` read it there.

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
  url,          // the real page after all redirects, without tracking labels, or null for pasted text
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
  title,        // string: Claude's title, or the source's if Claude gave none
  bullets,      // string[]
  note,         // the text after "Note:", or null
  complete,     // true for exactly 30 bullets, or for fewer with a note that explains why
}>
```

If the answer isn't complete, it asks Claude once more and returns the better of the two. Problems throw a `SiteError` here too.

**`POST /api/summarize`** takes `{ "input": string, "file"?: { "name", "title", "skippedPages" } }`. With `file`, `input` is the text of a PDF the visitor chose, already read in their browser, and is never treated as a link. The answer is one JSON object per line:

```
{"type":"stage","stage":"reading"}      also "writing", "checking"
{"type":"ping"}                         every 10 seconds, keeps slow connections open
{"type":"result","title":…,"bullets":[…],"note":…,"complete":true,"skippedPages":0,"source":{"kind":…,"url":…,"name":…}}
{"type":"error","code":…,"message":…,"pasteInstead":true,"forOwner":…}
```

- `pasteInstead` is true when pasting the text would help.
- `forOwner` says what the owner has to fix. It is only there on a Vercel preview, which only the owner can open.
- An empty request, one that can't be read, or a missing key gets an error status (400, 500 or 503) and one error line. Every later problem is the last line of an answer with status 200.
- The server gives up after 285 seconds. Vercel stops everything at 300, and then nobody could say why.

## Testing without keys

`npm test` needs no internet, no browser and no key.

- `tests/helpers/fake-claude.js` is a small server on this computer that answers like the real Claude, using saved sample replies from `tests/replies/`. `CLAUDE_API_URL` points the site at it.
- `tests/reader/fake-web.js` stands in for the internet.

Three more checks are run by hand, and none of them calls a paid service. The first two need `npm run build` first, and Playwright, which isn't part of this project.

- `node tests/browser/tool.check.js` uses the finished page in a real browser.
- `node tests/live/nine.js` runs the nine tests from `BUILD.md` in one visit on a phone, with real web pages. It can also save pictures: `node tests/live/nine.js [folder] [high|medium|low]`.
- `node tests/live/read.js https://…` shows what the site reads from one address.
