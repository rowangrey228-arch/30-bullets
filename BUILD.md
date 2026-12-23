# Build plan

Build, test and finish the website described here. `DESIGN.md` says how it looks. `SUMMARIZER.md` is the exact system prompt for the Claude API call.

Build the summarizer first and make sure it works, then add the clouds and galaxy around it.

## 1. The site
One page, one box. The visitor pastes text or a link and gets 30 bullet points of information from it. It accepts pasted text, articles, Wikipedia pages, PDFs, YouTube videos and Google links (follow them to the real page). Show the title, the bullets, a copy button and the source link. It must look good on a phone.

## 2. How it works
- Turn every input into plain text, then send it to the Claude API with `SUMMARIZER.md` as the system prompt. Use `claude-sonnet-5-6`, set in one place so it's easy to change.
- YouTube blocks most hosted servers, so don't scrape it. Give the link to the Gemini API, which can read public videos, and have it write detailed notes for Claude to use.
- Count the bullets in code. If there aren't 30 and no "Note:" line explains why, retry once.
- If a source can't be read or is too long, say so and ask for pasted text. Never guess or quietly cut it.
- Keep API keys on the server, limit uses per visitor per day, and refuse links to private network addresses.

## 3. The team
The owner is a beginner and will be away, so decide things yourself and log them in `DECISIONS.md`. Read the current Claude and Gemini API docs, write a short plan, then use subagents, in parallel where their work doesn't overlap:
- **Reader:** turns each type of input into text
- **Writer:** the Claude call and bullet checks
- **Designer:** the page, following `DESIGN.md`
- **Tester:** only tries to break things, never builds
- **Fact-checker:** compares every bullet with its source

## 4. Tests
There are no API keys in the build session, so test those calls with saved sample replies. To test quality, have one subagent follow `SUMMARIZER.md` on real text and the fact-checker grade it.

Try each of these:
1. A long Wikipedia page
2. A news article
3. A PDF
4. A Google link
5. Pasted text
6. A YouTube link
7. A 3-sentence text
8. A paywalled page
9. A broken link

Screenshot the page at phone width. Run every check in `DESIGN.md` too. Fix what fails and test again.

## 5. Rules
- Don't spend money, create accounts or put keys in the code.
- Push after each working step.
- Save lasting rules in `CLAUDE.md`.
- Replace `README.md` with one in plain English: what works, what doesn't, running costs, and click-by-click steps to add the keys, set a spending limit and go live on a free host.
