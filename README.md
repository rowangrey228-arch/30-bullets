# 30 Bullets

A one-page website. You paste text or a link, and it gives you the real information in 30 bullet points.

The site is built and tested, but **it isn't online yet**, because three things need you: a Claude key, a Google key and a free Vercel account. The steps are under [Put it online](#put-it-online).

## What works

| You paste | What happens |
|---|---|
| Text | It is summarized as it is. |
| An article or other web page | The site opens it and reads the article without menus, ads and comments. |
| A Wikipedia page | It reads the whole page, in any language. |
| A PDF, as a link or from your device | It reads all the text. A PDF from your device is read in your browser, and only its text is sent. |
| A YouTube video | Google's Gemini watches it and writes notes. Claude turns the notes into bullets. |
| A Google link | It finds the real page behind it and reads that. Public Google Docs work too. |

You always see the title, the bullets, a copy button and the source. If a source has fewer than 30 points, you get what it has and a note that says so.

## What doesn't work

- **Pages behind a paywall or a login.** The site says so and asks you to paste the text.
- **Sites that block automatic readers.** Some news sites and most social networks do this. Paste the text instead.
- **Scanned PDFs.** They are pictures of text. The site says so.
- **Private or unlisted videos, playlists and channels.** One public video at a time.
- **Very long texts.** The limit is 300,000 characters, about 50,000 words. The site never cuts a text quietly. It tells you it's too long.
- **Google search result pages and Google Sheets.** Open the result you want and paste its link.

## What it costs

| Part | Cost |
|---|---|
| Hosting (Vercel Hobby plan) | Free, for personal use only. If you pass the free limits, the site pauses. It doesn't charge you. |
| YouTube videos (Gemini free tier) | Free, up to 8 hours of video a day. Google may use what you send on the free tier to improve its products. |
| Claude, a normal article | About 2 to 4 cents |
| Claude, a very long Wikipedia page | About 10 cents |
| Claude, the longest text allowed | About 20 to 40 cents |

Claude is the only part that costs money. Two things protect you:

1. **Your spending limit at Anthropic** (step 2 below). This is the real safety net.
2. **Daily limits on the site:** 10 summaries per visitor and 100 for everyone together. The count is approximate. You can change both numbers in `settings.js`.

## Put it online

You do this once. Keep the two keys somewhere private while you work, and never put them in a file on GitHub. This repository is public, so anyone could use them.

### 1. Make this version the main one

The finished site is on a separate branch. Bring it into `main`:

1. Open [this page](https://github.com/rowangrey228-arch/30-bullets/compare/main...claude/optimistic-carson-fttgd3?expand=1).
2. Click **Create pull request**.
3. Click **Merge pull request**, then **Confirm merge**.

### 2. Get your Claude key and set a spending limit

1. Go to [platform.claude.com](https://platform.claude.com/) and sign up. This account is separate from the Claude app.
2. Add a payment method or credit when it asks.
3. Open [Spend limits](https://platform.claude.com/spending/spend-limits). Next to **Monthly spend limit**, click **Set limit** or **Adjust limit**. Enter an amount you're happy to lose in a bad month, such as `10`, and save.
4. Open [API keys](https://platform.claude.com/keys/api-keys) and click **Create key**. If it first offers other ways to connect, click **Somewhere else**.
5. Fill it in like this:
   - **Name:** `30-bullets`
   - **Expires:** **Never**. With any other choice, the site stops working on that day.
   - **Linked account:** your own name, marked **(you)**
   - **Scope:** the **Default** workspace, not **Organization**
6. Copy the key now, because you can't see it again later. It starts with `sk-ant-`.

### 3. Get your Google key for YouTube videos

You can skip this. Everything except YouTube links works without it.

1. Go to [aistudio.google.com/apikey](https://aistudio.google.com/apikey) and sign in with your Google account.
2. Accept the terms. If Google hasn't made a key for you, click **Create API key**.
   If it asks you to verify, scan the code it shows with your phone.
3. Copy the key. It can take a minute before it works.

Don't turn on billing there. Without billing, Gemini can't cost you anything.

### 4. Publish it with Vercel

1. Go to [vercel.com/signup](https://vercel.com/signup). Choose the free **Hobby** plan and **Continue with GitHub**.
2. Open [vercel.com/new](https://vercel.com/new). If you don't see `30-bullets` in the list, let Vercel see that repository on GitHub.
3. Next to `30-bullets`, click **Import**.
4. Open **Environment Variables** and add these two. Type the names exactly like this. If it asks for a type, choose **Secret**.

   | Name | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | your Claude key |
   | `GEMINI_API_KEY` | your Google key |

5. Leave everything else as it is and click **Deploy**.
6. When it's done, click the picture of your site. That address is public, so you can share it.

### 5. Try it

Paste a Wikipedia link first, then a YouTube link. If something doesn't work, look at [If something goes wrong](#if-something-goes-wrong).

## Change words, colors and movement

Everything you might want to change is in one file, `settings.js`, with a note beside each line.

1. Open [`settings.js`](settings.js) on GitHub.
2. Click the pencil at the top right (**Edit this file**).
3. Change only what is between the quote marks, or the number. Keep the quote marks and the comma.
4. Click **Commit changes…**, then **Commit changes** again.

Vercel updates your site by itself in a minute or two. If you made a typo, the update stops and your site stays as it was. To see what's wrong, open your project on [vercel.com](https://vercel.com/dashboard), click **Deployments**, then the red one. It names the line in plain English.

## If something goes wrong

| The site says | What to do |
|---|---|
| "This site isn't switched on yet" | The Claude key is missing. Add `ANTHROPIC_API_KEY` (step 4), then redeploy. |
| "This site needs a fix from its owner" | A key or a model name is wrong. Try the site again, then open your project on Vercel and click **Logs**. The red line says what to fix. The free plan keeps it for only an hour. |
| "This site has used up its budget for now" | You reached your spending limit, or your credit ran out. Raise it at [Spend limits](https://platform.claude.com/spending/spend-limits). |
| "YouTube links aren't switched on yet" | Add `GEMINI_API_KEY`, then redeploy. |
| "Video links have reached their limit for now" | Google's free limit is used up. It comes back the next day. |

**To redeploy** after you change a key: open your project on Vercel, click **Deployments**, click the three dots next to the top one, then **Redeploy**.

**If a key ever leaks**, delete it where you made it (step 2 or 3), make a new one, change it in Vercel and redeploy.

**To take the site offline**, open your project on Vercel, click **Settings**, scroll down to **Pause Project** and click the button. You can turn it on again in the same place.

## For a developer

Node 24, no framework. `npm install`, then `npm run dev`. Tests: `npm test`. [`PLAN.md`](PLAN.md) shows how the parts fit together, [`DECISIONS.md`](DECISIONS.md) says why, and [`CLAUDE.md`](CLAUDE.md) holds the rules for changing it.
