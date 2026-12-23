# Decisions

What was decided while building this site, and why. Newest at the bottom of each part.

## Hosting and tools

- **Vercel's free plan (Hobby) hosts the site.** It allows 5 minutes per request, which long videos need, and it pauses instead of charging you if you go over the free amounts. It is for personal, non-commercial sites.
- **Vite builds the page, with no big framework.** One page doesn't need one, and there is less to go wrong.
- **The build checks `settings.js` first.** A typo stops the build with a plain-English message, and the last good version of the site stays online.
- **`htmlparser2` is pinned to version 12 in `package.json`.** The version that `linkedom` asks for has a known weakness with deeply nested pages. Remove the pin once `linkedom` updates.

## Reading sources

- **Links to private network addresses are refused at the moment of connecting**, not only when the link is first checked. A web address can change where it points between those two moments.
- **PDFs the visitor chooses are read in their own browser**, and only the text is sent. Vercel refuses uploads over 4.5 MB, and many PDFs are larger.
- **YouTube videos go to Gemini as a link.** YouTube itself is never opened by this site.
- **A page of Google search results is refused with an explanation.** It holds many short previews, not one source.

## Writing the bullets

- **`claude-sonnet-5-6` writes the bullets**, as `BUILD.md` asks. The name is in `settings.js`.
- **If the second try still has the wrong number of points, the visitor sees the closest one with a line that says so.** An honest near miss is more useful than an error.
- **If the second try fails for another reason, the visitor still gets the near miss from the first.**
- **If Claude's safety check declines a source, the request may be answered by another Claude model that Anthropic chooses.** This is Anthropic's own fallback setting. Without it, harmless pages about medicine or security could fail. The second model continues where the first stopped, so what the first one wrote is kept.

## Limits and costs

- **10 summaries per visitor per day, 100 for everyone together, 300,000 characters per source.** All three are in `settings.js`.
- **The daily count is kept in Vercel's free cache, so it is approximate.** The spending limit you set at Anthropic is the real safety net. A stricter count would need a database account.
- **Visitors are counted by a scrambled form of their internet address.** The address itself is never saved.
