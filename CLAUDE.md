# Rules for this project

A one-page site: paste text or a link, get 30 bullet points. The owner is a beginner, so explain things in plain English.

- `BUILD.md`, `DESIGN.md` and `SUMMARIZER.md` belong to the owner. Follow them; don't edit them unless asked.
- `SUMMARIZER.md` is sent to Claude word for word. Never copy it into code or add to it there.
- Every word, color, font, number and model name the owner might change lives in `settings.js` with a plain note beside it. Never write visitor-facing words anywhere else.
- Never put an API key in the code, in `settings.js` or in a commit. Keys live only in the host's environment variables.
- Never guess or shorten a source. If it can't be read in full, stop with a clear message and ask for pasted text.
- Every web address the server opens goes through `server/reader/safe-fetch.js`, which blocks private networks. Never use plain `fetch` for a visitor's link.
- Text from a source or from an AI is shown as text, never as HTML.
- The tool must work when the 3D background doesn't. Nothing in the tool may depend on `src/scene/`.
- No YouTube and no videos. The owner dropped them, so don't add or mention them, although `BUILD.md` still describes them.
- No limit on how many summaries people make. The owner dropped it, so don't add or mention one, although `BUILD.md` still asks for it.
- Tests never call a paid service. They use the fake servers in `tests/helpers/` and saved replies in `tests/replies/`.
- Before every push: `npm test` and `npm run build` must pass. Push after each working step, and push early versions of a new design often. Vercel shows every push, and the owner watches it there, so the tool must work in each one.
- Log choices that a later reader would question in `DECISIONS.md`.

## Commands

- `npm run dev`: the site on this computer, updating as you edit
- `npm test`: all automatic tests
- `npm run build`: checks `settings.js`, then makes the finished site in `dist/`
- `npm start`: runs the finished site from `dist/`
