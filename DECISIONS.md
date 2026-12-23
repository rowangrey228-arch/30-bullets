# Decisions

What was decided while building this site, and why. Newest at the bottom of each part.

## Hosting and tools

- **Vercel's free plan (Hobby) hosts the site.** It allows 5 minutes per request, which long texts can need, and it pauses instead of charging you if you go over the free amounts. It is for personal, non-commercial sites.
- **Vite builds the page, with no big framework.** One page doesn't need one, and there is less to go wrong.
- **The build checks `settings.js` first.** A typo stops the build with a plain-English message, and the last good version of the site stays online.
- **`htmlparser2` is pinned to version 12 in `package.json`.** The version that `linkedom` asks for has a known weakness with deeply nested pages. Remove the pin once `linkedom` updates.

## Reading sources

- **Links to private network addresses are refused at the moment of connecting**, not only when the link is first checked. A web address can change where it points between those two moments.
- **PDFs the visitor chooses are read in their own browser**, and only the text is sent. Vercel refuses uploads over 4.5 MB, and many PDFs are larger.
- **YouTube was built, then taken out**, because the owner decided not to use it. `BUILD.md` still describes it. A YouTube link now gets the message that asks for pasted text, and the site needs no Google key. The finished code and its tests are in commit `2cee7d1` if it is ever wanted again.
- **The site says honestly what it is when it opens a page.** It doesn't pretend to be a person's browser and doesn't try to get around paywalls or robot checks. Some sites refuse it for that reason, and then it asks for pasted text.
- **A free sample in front of a paywall counts as unreadable.** Summarizing half an article would be guessing at the rest.
- **A page of Google search results is refused with an explanation.** It holds many short previews, not one source.
- **Google News links are followed the way Google's own page does it.** There is no official way, so this could stop working one day. The visitor then sees a message that asks for pasted text.
- **Every page and PDF is taken apart on a separate thread with a time limit.** A file made to freeze the reader can't freeze the site.

## Writing the bullets

- **`claude-sonnet-5-6` writes the bullets**, as `BUILD.md` asks. The name is in `settings.js`.
- **If the second try still has the wrong number of points, the visitor sees the closest one with a line that says so.** An honest near miss is more useful than an error.
- **If the second try fails for another reason, the visitor still gets the near miss from the first.**
- **If Claude's safety check declines a source, the request may be answered by another Claude model that Anthropic chooses.** This is Anthropic's own fallback setting. Without it, harmless pages about medicine or security could fail. The second model continues where the first stopped, so what the first one wrote is kept.

## Costs

- **Everyone can make as many summaries as they like.** `BUILD.md` asks for a daily limit per visitor, and the site had one, but the owner decided against it. The Claude credit is bought in advance and doesn't refill by itself, so the owner can't lose more than that. The finished code and its tests are in commit `b9259d1` if it is ever wanted again.
- **One source can have up to 300,000 characters.** That is a number in `settings.js`. Reading and writing up one text has to fit in the 5 minutes that Vercel allows.
- **On a Vercel preview, an error also says what the owner has to fix.** Only the owner can open a preview, and a beginner won't find the answer in the host's log. The public site shows visitors the plain message only. No message ever contains any part of the key.

## Testing without keys

- **The sample answers were written by Claude following `SUMMARIZER.md` by hand**, from the real text the site read. They are in `tests/replies/claude/live/`. A second Claude then checked every bullet against its source.
