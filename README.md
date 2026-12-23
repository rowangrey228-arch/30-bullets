# 30 Bullets

A one-page website. You paste text or a link, and it gives you the real information in 30 bullet points.

**See it now:** open the [preview](https://30-bullets-git-claude-optimistic-carson-fttgd3-30-1eb3.vercel.app). Only you can open it, with your Vercel login. It always shows the newest version.

The site needs a Claude key from you before it can write bullets. The steps are under [Switch it on](#switch-it-on).

## What works

| You paste | What happens |
|---|---|
| Text | It is summarized as it is. |
| An article or other web page | The site opens it and reads the article without menus, ads and comments. |
| A Wikipedia page | It reads the whole page, in any language. |
| A PDF, as a link or from your device | It reads all the text. A PDF from your device is read in your browser, and only its text is sent. |
| A Google link | It finds the real page behind it and reads that. Public Google Docs work too. |

You always see the title, the bullets, a copy button and the source. If a source has fewer than 30 points, you get what it has and a note that says so.

## What doesn't work

- **Pages behind a paywall or a login.** The site says so and asks you to paste the text.
- **Sites that block automatic readers.** Some news sites and most social networks do this. Paste the text instead.
- **Scanned PDFs.** They are pictures of text. The site says so.
- **Very long texts.** One text can have up to 300,000 characters, about 50,000 words. The site never cuts a text quietly. It tells you it's too long.
- **Google search result pages and Google Sheets.** Open the result you want and paste its link.

## What it costs

| Part | Cost |
|---|---|
| Hosting (Vercel's free Hobby plan) | Free, for personal use only. If the site gets very busy, Vercel pauses it. It doesn't charge you. |
| Claude, a normal article | About 2 to 4 cents |
| Claude, a very long Wikipedia page | About 10 cents |
| Claude, the longest text it takes | About 20 to 40 cents |

Claude is the only part that costs money. Everyone who can open the site can make as many summaries as they like, and each one is paid from the Claude credit you bought. When that credit is used up, the site says so and stops until you buy more.

**Keep auto-reload off** on Anthropic's [Billing](https://platform.claude.com/spending/billing) page. Then nothing more is ever taken from your card by itself.

## Switch it on

You do this once. Never put the key in a file on GitHub. This repository is public, so anyone could use it.

### 1. Buy Claude credit and get your key

1. Go to [platform.claude.com](https://platform.claude.com/) and sign up. This account is separate from the Claude app.
2. Open [Billing](https://platform.claude.com/spending/billing) and click **Buy credits**. The smallest amount is $5. Start small: credit can't be refunded, and it expires after a year.
3. Leave **auto-reload** off.
4. Open [API keys](https://platform.claude.com/keys/api-keys) and click **Create key**. If it first offers other ways to connect, click **Somewhere else**.
5. Fill it in like this:
   - **Name:** `30-bullets`
   - **Expires:** **Never**. With any other choice, the site stops working on that day.
   - **Linked account:** your own name, marked **(you)**
   - **Scope:** the **Default** workspace, not **Organization**
6. Copy the key right there, in the window that shows it. It starts with `sk-ant-`. You can't see it in full again, and the shortened one in the list doesn't work.

### 2. Give the key to Vercel

1. Open [Environment Variables](https://vercel.com/30-1eb3/30-bullets/settings/environment-variables) in your Vercel project.
2. Type the name exactly like this: `ANTHROPIC_API_KEY`
3. Paste your key as the value. If it asks for a type, choose **Secret**. Leave all environments ticked.
4. Click **Save**.

Vercel only gives the key to versions made after you saved it. So if the site already existed, [redeploy it](#if-something-goes-wrong).

### 3. Make this version the live one

The finished site is on a separate branch. Bringing it into `main` publishes it. Until you do this, your project's main address says "404: NOT_FOUND", because `main` holds only your documents.

1. Open [this page](https://github.com/rowangrey228-arch/30-bullets/compare/main...claude/optimistic-carson-fttgd3?expand=1).
2. Click **Create pull request**.
3. Click **Merge pull request**, then **Confirm merge**.
4. Wait a minute or two. Then open your [Vercel project](https://vercel.com/30-1eb3/30-bullets) and click **Visit**. That address is public, so you can share it.

### 4. Try it

Paste a Wikipedia link. If something doesn't work, look at [If something goes wrong](#if-something-goes-wrong).

## Change words, colors and movement

Everything you might want to change is in one file, `settings.js`, with a note beside each line.

1. Open [`settings.js`](settings.js) on GitHub.
2. Click the pencil at the top right (**Edit this file**).
3. Change only what is between the quote marks, or the number. Keep the quote marks and the comma.
4. Click **Commit changes…**, then **Commit changes** again.

Vercel updates your site by itself in a minute or two. If you made a typo, the update stops and your site stays as it was. To see what's wrong, open your project on Vercel, click **Deployments**, then the red one. It names the line in plain English.

## If something goes wrong

| The site says | What to do |
|---|---|
| "404: NOT_FOUND" | You opened the main address, but the site isn't on `main` yet. Do [step 3](#3-make-this-version-the-live-one), or open the [preview](https://30-bullets-git-claude-optimistic-carson-fttgd3-30-1eb3.vercel.app). |
| "This site isn't switched on yet" | This version has no Claude key. Do step 2, then redeploy. |
| "This site needs a fix from its owner" | The key or the model name is wrong. On a preview, the site says below the message what to fix. On the public site, try again, then open your project on Vercel and click **Logs**. The red line says what to fix. The free plan keeps it for only an hour. |
| "This site has used up its budget for now" | Your Claude credit is used up. Open [Billing](https://platform.claude.com/spending/billing) and click **Buy credits**. If there is still credit, you once set a monthly amount at Anthropic and reached it. Raise it [here](https://platform.claude.com/spending/spend-limits). |

**To redeploy** after you change the key: open your project on Vercel and click **Deployments**. Find the top one marked **Production**, or the top one marked **Preview** if you haven't done step 3 yet. Click the three dots next to it, then **Redeploy**.

**If the key ever leaks**, delete it at [API keys](https://platform.claude.com/keys/api-keys), make a new one, change it in Vercel and redeploy.

**To take the site offline**, open your project on Vercel, click **Settings**, scroll down to **Pause Project** and click the button. You can turn it on again in the same place.

## Start over on a new Vercel account

1. Go to [vercel.com/signup](https://vercel.com/signup). Choose the free **Hobby** plan and **Continue with GitHub**.
2. Open [vercel.com/new](https://vercel.com/new). If you don't see `30-bullets` in the list, let Vercel see that repository on GitHub.
3. Next to `30-bullets`, click **Import**.
4. Open **Environment Variables** and add `ANTHROPIC_API_KEY` with your key.
5. Leave everything else as it is and click **Deploy**.

## For a developer

Node 24, no framework. `npm install`, then `npm run dev`. Tests: `npm test`. [`PLAN.md`](PLAN.md) shows how the parts fit together, [`DECISIONS.md`](DECISIONS.md) says why, and [`CLAUDE.md`](CLAUDE.md) holds the rules for changing it.
