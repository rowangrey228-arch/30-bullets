# 30 Bullets

A one-page website. You paste text or a link, and it gives you the real information in 30 bullet points.

**See it now:** open the [test version](https://30-bullets-git-claude-optimistic-carson-fttgd3-30-1eb3.vercel.app). Only you can open it, with your Vercel login. It always shows the newest version. Nothing is published yet, so the project's main address says "404: NOT_FOUND".

The site needs a Claude key from you before it can write bullets. The steps are under [Switch it on](#switch-it-on).

## What works

| You paste | What happens |
|---|---|
| Text | It is summarized as it is. |
| An article or other web page | The site opens it and reads the article without menus, ads and comments. In tests this worked with the BBC, NPR, NASA, Al Jazeera, WIRED, GOV.UK, the WHO and many blogs. |
| A Wikipedia page | It reads the whole page, in other languages too. |
| A PDF, as a link or from your device | It reads all the text. A PDF from your device is read in your browser, and only its text is sent. |
| A Google link | It finds the real page behind it and reads that. Google News stories work too. |
| A Google Doc, Google Slides or a PDF on Google Drive | It reads the text, if anyone with the link can open the file. |

You always see the title, the bullets, a copy button and the source. If a source has fewer than 30 points, you get what it has and a note that says so.

**Not tried yet:** the site's own connection to Claude, because that needs your key. The tests used answers that Claude had written beforehand. In a check of 213 such bullets, 206 matched their source. So look at the source before you rely on one.

## What doesn't work

When the site can't read something, it says why. If you can open the page yourself, copy its text and paste that.

- **Sites that turn away automatic readers.** In tests these did: Reuters, AP, The New York Times, The Wall Street Journal, Medium, Quora and Stack Overflow. This can change at any time.
- **Pages that need a login, and most social networks.** Facebook, Instagram, Reddit and X all failed in tests.
- **Paid articles**, such as many in Nature. The site refuses their free samples too, because half an article isn't enough.
- **Scanned PDFs and PDFs with a password.** A scan is only a picture of text.
- **Word and Excel files.** Save them as a PDF first.
- **Very long texts.** One text can have up to 300,000 characters, about 50,000 words. The site never cuts a longer one quietly. It asks you for the part you need.
- **Google search results, Google Sheets and Drive folders.** From a search, open the result you want and paste its link.

## What it costs

| Part | Cost |
|---|---|
| Hosting (Vercel's free Hobby plan) | Free, for personal or non-commercial use. If the site gets very busy, Vercel pauses it. It doesn't charge you. |
| Claude, a normal article | About 2 to 5 cents |
| Claude, a very long Wikipedia page | About 10 cents |
| Claude, the longest text it takes | About 20 to 25 cents |

Claude is the only part that costs money. These amounts are worked out from Anthropic's prices, not measured yet. If an answer has the wrong number of points, the site asks Claude once more, and that costs about the same again.

You buy Claude credit in advance. When it's used up, the site says so and stops until you buy more. **Keep auto-reload off** on Anthropic's [Billing](https://platform.claude.com/spending/billing) page. Then nothing more is ever taken from your card by itself.

**To set a monthly limit as well,** open [Spend limits](https://platform.claude.com/spending/spend-limits). Next to **Monthly spend limit**, click **Set limit** or **Adjust limit** and type an amount.

## Switch it on

You do this once. Never put the key in a file on GitHub. Anyone who can see the file could use it.

### 1. Get Claude credit and a key

1. Go to [platform.claude.com](https://platform.claude.com/) and sign up. This account is separate from the Claude app.
2. Open [Billing](https://platform.claude.com/spending/billing) and click **Buy credits**. The smallest amount is $5. Start small: credit can't be refunded, and it expires after a year. Leave **auto-reload** off. If you pay for Claude Max, Ultra or Team, [claim your plan's monthly credit](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers) first.
3. Open [API keys](https://platform.claude.com/keys/api-keys) and click **Create key**. If it first offers other ways to connect, click **Somewhere else**.
4. Fill it in like this:
   - **Name:** `30-bullets`
   - **Expires:** **Never**. With any other choice, the site stops working on that day.
   - **Linked account:** your own name, marked **(you)**
   - **Scope:** the **Default** workspace, not **Organization**
5. Copy the key right there, in the window that shows it. It starts with `sk-ant-`. You can't see it in full again, and the shortened one in the list doesn't work.

### 2. Give the key to Vercel

1. Open [this form](https://vercel.com/30-1eb3/30-bullets/settings/environment-variables?create=1&key=ANTHROPIC_API_KEY&envs=production,preview&type=secret). The name in it must be exactly `ANTHROPIC_API_KEY`.
2. Paste your key as the value.
3. Check that **Preview** is ticked. That is Vercel's word for a test version.
4. Click **Save**.

### 3. Make a new test version

Vercel gives the key only to versions made after you saved it. So make a new one now. Every later version gets the key by itself.

1. Open [Deployments](https://vercel.com/30-1eb3/30-bullets/deployments), the list of all versions.
2. Find the top one marked **Preview**. Click the three dots next to it, then **Redeploy**.
3. In the window that opens, click **Redeploy** again.
4. Wait until the new one at the top says **Ready**.

### 4. Try it

Open the [test version](https://30-bullets-git-claude-optimistic-carson-fttgd3-30-1eb3.vercel.app) and paste a Wikipedia link. If something doesn't work, look at [If something goes wrong](#if-something-goes-wrong).

## Moving around

- **Mouse or trackpad:** scroll down to fly in to the box, and up to fly back out. It works from anywhere, as often as you like.
- **Phone or tablet:** swipe up to fly in, and down to fly back out.
- **Keyboard:** `End` takes you all the way in, and `Home` takes you back to the title. While you type in the box, the keys only move the cursor.
- **Over a long list of bullets,** the list scrolls first. At its end, pause for a moment and scroll again to move on.

A slower phone or computer gets a simpler picture by itself, so that it stays smooth. People who have switched off animations on their device get a still picture and a normal page. So do devices that can't show 3D.

To see what they see, put one of these at the end of the test version's address: [`?quality=high`](https://30-bullets-git-claude-optimistic-carson-fttgd3-30-1eb3.vercel.app/?quality=high), [`?quality=medium`](https://30-bullets-git-claude-optimistic-carson-fttgd3-30-1eb3.vercel.app/?quality=medium), [`?quality=low`](https://30-bullets-git-claude-optimistic-carson-fttgd3-30-1eb3.vercel.app/?quality=low) or [`?quality=still`](https://30-bullets-git-claude-optimistic-carson-fttgd3-30-1eb3.vercel.app/?quality=still).

## Change words, colors and movement

Everything you might want to change is in one file, `settings.js`, with a note beside each line.

1. Open [`settings.js`](https://github.com/rowangrey228-arch/30-bullets/blob/claude/optimistic-carson-fttgd3/settings.js) with this link. The front page of your GitHub project doesn't show it, because the finished site is on a branch, a separate copy.
2. Click the pencil at the top right.
3. Change only what is between the quote marks, or the number. Keep the quote marks and the comma.
4. Click **Commit changes…**. Leave it on the choice that saves to this branch, not to a new one. Then click **Commit changes** again.

For example:

- `introSeconds` is how long the way from the sky to the box takes.
- `moonSize`, `letterGlow` and `frost` change the moon, the light of the big name and the frosted glass behind it. 1 is how it is now.
- `title` under FONTS is the font of the big name.

Vercel makes a new test version by itself. After a minute or two you see it at the [same address](https://30-bullets-git-claude-optimistic-carson-fttgd3-30-1eb3.vercel.app).

If you made a typo, no new version is made. To see what's wrong, open [Deployments](https://vercel.com/30-1eb3/30-bullets/deployments), click the one marked **Error**, then **Building**. The red part names the line or the setting in plain English.

## If something goes wrong

| You see | What to do |
|---|---|
| "404: NOT_FOUND" | You opened the project's main address, and nothing is published there. Open the [test version](https://30-bullets-git-claude-optimistic-carson-fttgd3-30-1eb3.vercel.app) instead. |
| "This site isn't switched on yet" | This version has no Claude key. Do [step 2](#2-give-the-key-to-vercel), then [step 3](#3-make-a-new-test-version). |
| "This site needs a fix from its owner" | The key or the model name is wrong. The line below the message says what to fix. |
| "This site has used up its budget for now" | Your Claude credit is used up. Open [Billing](https://platform.claude.com/spending/billing) and click **Buy credits**. If there is still credit, you reached the monthly limit you once set. Raise it under [Spend limits](https://platform.claude.com/spending/spend-limits). |
| "Claude is busy right now" | Wait a minute and try again. A new Claude account may only send a little at a time, so a few long texts in a row can be enough. |

**If the key ever leaks**, delete it at [API keys](https://platform.claude.com/keys/api-keys) and make a new one. Change it in Vercel under [Environment Variables](https://vercel.com/30-1eb3/30-bullets/settings/environment-variables), then do [step 3](#3-make-a-new-test-version) again.

## If you want to publish it one day

You don't have to. Publishing gives the site an address that everyone can open, and every summary they make is paid from your Claude credit.

1. Open [this page](https://github.com/rowangrey228-arch/30-bullets/compare/main...claude/optimistic-carson-fttgd3?quick_pull=1) and click **Create pull request**.
2. Click **Merge pull request**, then **Confirm merge**. If GitHub offers to delete the branch, don't. The test version needs it.
3. Wait a minute or two. Then open your [Vercel project](https://vercel.com/30-1eb3/30-bullets) and click **Visit**. That address is public, so you can share it.

From then on, edit [this copy of `settings.js`](https://github.com/rowangrey228-arch/30-bullets/blob/main/settings.js) to change the public site.

**If it needs a fix from you,** the public site doesn't show what is wrong. Try a summary yourself, then open your project on Vercel and click **Logs**. The red line says what to fix. The free plan keeps it for only an hour.

**To take it offline,** open your project on Vercel and click **Settings**. On the **General** page, scroll down to **Pause Project** and click the button. You can turn it on again in the same place.

## Start over on a new Vercel account

The Vercel links above belong to the old account. The new one has pages with the same names.

1. Go to [vercel.com/signup](https://vercel.com/signup). Choose the free **Hobby** plan and **Continue with GitHub**.
2. Open [vercel.com/new](https://vercel.com/new) and click **Import** next to `30-bullets`. If it isn't in the list, click **Adjust GitHub App Permissions** and let Vercel see it.
3. Leave everything as it is and click **Deploy**. This first version says "404: NOT_FOUND".
4. In the new project, open **Environment Variables** and add your key, as in [step 2](#2-give-the-key-to-vercel).
5. Open **Deployments** and click **Create Deployment**. Type `claude/optimistic-carson-fttgd3` and click **Create Deployment** again. That makes the test version.

## For a developer

Node 24, no framework. `npm install`, then `npm run dev`. Tests: `npm test`. [`PLAN.md`](PLAN.md) shows how the parts fit together, [`DECISIONS.md`](DECISIONS.md) says why, and [`CLAUDE.md`](CLAUDE.md) holds the rules for changing it.
