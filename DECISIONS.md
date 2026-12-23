# Decisions

What was decided while building this site, and why. Newest at the bottom of each part.

## Hosting and tools

- **Vercel's free plan (Hobby) hosts the site.** It allows 5 minutes per request, which long texts can need, and it pauses instead of charging you if you go over the free amounts. It is for personal or non-commercial sites.
- **Vite builds the page, with no big framework.** One page doesn't need one, and there is less to go wrong.
- **The build checks `settings.js` first.** A typo stops the build with a plain-English message, so a broken version never goes online.
- **`htmlparser2` is pinned to version 12 in `package.json`.** The older one that `linkedom` asks for brings along a package with known weaknesses in deeply nested pages. Remove the pin once `linkedom` updates.
- **On a Vercel preview, an error also says what the owner has to fix.** Only the owner can open a preview, and a beginner won't find the answer in the host's log. A public version shows the plain message only, except when Vercel itself stops a request: then its short error code shows on every version. No message ever contains any part of the key.
- **Nothing is published for now.** The owner wants test versions only. So the finished site stays on its branch, and the project's main address says "404: NOT_FOUND".

## The page

- **Scrolling flies the camera instead of moving the page.** The owner asked for a zoom that works from anywhere, in and out, any number of times. So `src/zoom.js` catches the wheel, the swipes and the keys itself.
- **A list of bullets scrolls first, and the push that moved it never moves the camera too.** Otherwise one long swipe would throw the visitor out of the galaxy.
- **The page measures its own speed and picks a simpler or finer picture by itself.** The name of the graphics card only gives a first guess. A simpler picture that doesn't help is taken back, because some phones save power by showing only 30 pictures a second.
- **The buttons ignore a second tap for 0.6 seconds.** "Get 30 bullets" turns into "Stop" in the same place, so a double tap ended what it had just started.
- **A connection that is silent for 90 seconds is given up.** The server sends a line at least every 10 seconds. The time a phone sleeps doesn't count, because the answer may be there when it wakes up.
- **"Copy" falls back on an outdated command, and text copied by hand is plain.** Some browsers refuse the new way, and the light colors of the page can't be read on white.
- **Browsers from before 2024 get plain headlines, and those from before 2023 a plain dark panel.** They can't fill letters with a blend of colors, or can't mix colors.
- **A still galaxy replaces the moving one for people who have switched off animations, and on devices without 3D.** `DESIGN.md` asks for it. Without a graphics card, the processor would draw everything far too slowly, so that counts as no 3D. A slow graphics card gets the simplest moving picture.
- **The lower part of the galaxy view has only a few stars.** The owner saw that and accepted it, so it isn't a fault to fix.
- **Above the clouds it is night, with a big moon at the middle right.** `DESIGN.md` still describes a blue day sky with a little warmth near the horizon. The owner changed that later: "Above the clouds, it just needs to be nighttime. And there should be a big moon above the clouds." The letters glow because the owner asked for that too. Everything below the clouds stayed as it was.
- **The clouds are one closed sea with gentle hills and valleys.** `DESIGN.md` describes layers of clouds that rush past on both sides. The owner saw tall ones and didn't want them to "spike up", then saw a flat sea and found it "too flat": there should be "some differential in height and size and shape", like in regular clouds. So no hill is higher than half its width.
- **The way down leads through plain mist, and no hill comes near it.** The owner had seen glitches there and could look through the clouds. Mist without any pattern can't flicker, and it hides everything else until the galaxy opens. The owner likes it like this.
- **The name hangs in the open sky, without the glass behind it.** `DESIGN.md` asks for a panel of frosted glass. The owner saw it wet, frozen and smooth like a door, and then wrote: "Remove the glass behind it, but keep the glowing letters exactly where they are."
- **The letters, their font and their light are finished.** The owner likes them as they are. Two other fonts were liked as well, Zalando Sans Expanded and Kanit.
- **The clouds, the moon and the stars are drawn by code.** Photos of real ones were only looked at to compare. None of them is in this project.

## Reading sources

- **Links to private network addresses are refused at the moment of connecting**, not only when the link is first checked. A web address can change where it points between those two moments.
- **PDFs the visitor chooses are read in their own browser**, and only the text is sent. Vercel refuses uploads over 4.5 MB, and many PDFs are larger.
- **YouTube was built, then taken out**, because the owner decided not to use it. `BUILD.md` still describes it. A YouTube link now gets the message that asks for pasted text, and the site needs no Google key. The finished code and its tests are in commit `2cee7d1` if it is ever wanted again.
- **The site says honestly what it is when it opens a page.** It doesn't pretend to be a person's browser and doesn't try to get around paywalls or robot checks. Some sites refuse it for that reason, and then it asks for pasted text.
- **A free sample in front of a paywall counts as unreadable.** Summarizing half an article would be guessing at the rest.
- **A link is refused if it leads to a general page instead of the article.** Many sites send visitors of a deleted article to their front page without saying so. The pasted address is compared with the last address and the title there. When in doubt, the visitor is asked for the text, because a summary of the wrong page would be worse.
- **Some short honest pages are still refused**, such as help on switching on JavaScript, or a very short privacy policy. They can't be told from real notices with certainty.
- **A page of Google search results is refused with an explanation.** It holds many short previews, not one source.
- **Google News links are followed the way Google's own page does it.** There is no official way, so this could stop working one day. The visitor then sees a message that asks for pasted text.
- **Every page and PDF is taken apart on a separate thread with a time limit.** A file made to freeze the reader can't freeze the site.
- **Each page or PDF has its own memory limit, and two are read at once.** A small PDF can unpack to gigabytes. Watching each one by itself keeps it from ending what other visitors are reading. With two at once, even several such files fit into the 2,048 MB that Vercel gives. Everyone else waits a moment for a turn, and nobody is refused.
- **An article split over more than 60 pages is given up.** Real articles have far fewer, but a page made to waste time can always name a next one.
- **HTTP/2, the newer way to open pages, is switched off.** It puts all visits to one site on a single connection. Giving up on one page, because it's too big or the visitor left, then breaks the visits after it.
- **A compressed page that a server cuts in half but calls complete isn't noticed.** The library that opens pages accepts it on purpose, because common browsers accept such slightly faulty pages too. A connection that breaks halfway is noticed, and the visitor is told.
- **A page that doesn't say which alphabet it uses is refused if its letters come out as nonsense**, as on some old Russian pages. A guess could send wrong words to Claude. In languages such as Polish only a few letters come out wrong, and that goes unnoticed.

## Writing the bullets

- **`claude-sonnet-5-6` writes the bullets**, as `BUILD.md` asks. The name is in `settings.js`.
- **If the second try still has the wrong number of points, the visitor sees the closest one with a line that says so.** An honest near miss is more useful than an error.
- **If the second try fails for another reason, the visitor still gets the near miss from the first.**
- **If Claude's safety check declines a source, the request may be answered by another Claude model that Anthropic chooses.** This is Anthropic's own fallback setting. Without it, harmless pages about medicine or security could fail. The second model continues where the first stopped, so what the first one wrote is kept.
- **Claude gets the title, author, date and address of a source along with its text.** The fact check found bullets that said "on Monday" without a date. Claude can only name the day, the author or the site if it knows them. The author and the date go along only if the page states them clearly, because a wrong one is worse than none.
- **Lists with other marks than "- " count too**, such as numbers or "•". Otherwise a good answer would count as empty, and the site would pay for a second one.

## Costs

- **Everyone can make as many summaries as they like.** `BUILD.md` asks for a daily limit per visitor, and the site had one, but the owner decided against it. The Claude credit is bought in advance and doesn't refill by itself, so the owner can't lose more than that. The finished code and its tests are in commit `b9259d1` if it is ever wanted again.
- **One source can have up to 300,000 characters.** That is a number in `settings.js`. Reading and writing up one text has to fit in the 5 minutes that Vercel allows.

## Testing without keys

- **The sample answers were written by Claude following `SUMMARIZER.md` by hand**, from the full text of eight sources. Six of them are in `tests/replies/claude/live/`, and `tests/live/nine.js` uses them.
- **A second Claude compared all 213 sample bullets with their sources.** 206 were right, 4 overstated something, 2 were wrong and 1 held a detail that isn't in its source. Every number written in digits stood in its source. The site's own call to Claude has never been tried for real, because there was no key.
