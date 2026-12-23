// ─────────────────────────────────────────────────────────────────────────────
//  SETTINGS
//  Everything you might want to change on the site is in this one file.
//
//  How to change something:
//    1. Change only what is between the quote marks ' ' or the number itself.
//    2. Keep the quote marks and the comma at the end of the line.
//    3. If your words contain an apostrophe, write it like this: don\'t
//
//  If a change breaks something, your live site keeps showing the last good
//  version, so you can't take it down by making a mistake here.
//
//  Never put a password or an API key in this file. Visitors can read it.
// ─────────────────────────────────────────────────────────────────────────────

export default {

  // ── THE NAME AND THE OPENING ───────────────────────────────────────────────

  // The site's name. Shown big over the clouds and in the browser tab.
  siteName: '30 Bullets',

  // The one short line under the name.
  tagline: 'Long reads and videos, in 30 clear points.',

  // One sentence for Google results and link previews.
  description: 'Paste text or a link and get its real information in 30 bullet points.',

  // The small hint at the bottom of the first screen.
  scrollHint: 'Scroll',


  // ── WORDS IN THE TOOL ──────────────────────────────────────────────────────

  words: {
    // The heading above the box, and the smaller line under it.
    heading: 'What do you want to know?',
    intro: 'Paste text or a link. You get what it says in 30 bullet points.',

    // Inside the empty box.
    placeholder: 'An article, a Wikipedia page, a PDF, a YouTube video, a Google link, or plain text',

    // Read out to blind visitors as the name of the box.
    boxLabel: 'Text or link',

    // The main button, and the smaller one for a PDF saved on their device.
    button: 'Get 30 bullets',
    pdfButton: 'Choose a PDF',
    pdfReady: 'Ready: {name}',
    pdfRemove: 'Remove',

    // Shown while the visitor waits.
    reading: 'Reading it now',
    watching: 'Watching the video. This can take a few minutes',
    writing: 'Writing your 30 points',
    checking: 'Checking the count',
    stop: 'Stop',

    // Shown with the finished bullets.
    copy: 'Copy',
    copied: 'Copied',
    copyFailed: 'Press and hold to copy',
    source: 'Source',
    pastedText: 'Text you pasted',
    another: 'Summarize something else',
    usesLeft: '{left} left today',
    wrongCount: 'Claude gave {count} points this time, not 30.',
    skippedPages: 'Pages with no readable text, not included: {count}.',

    // Shown only if the visitor has switched JavaScript off.
    needsJavaScript: 'This page needs JavaScript to work. Please switch it on in your browser.',

    // What visitors see when something can't be done. The words in curly
    // brackets, like {limit}, are filled in by the site. Keep them as they are.
    errors: {
      empty: 'Paste some text or a link first.',
      too_short: 'That is too short to summarize. Paste a few sentences or a link.',
      too_long: 'That is too long: {length} characters. The limit is {limit}. Paste the part you need.',
      too_big: 'That file is too big to read here. Paste the part you need.',
      broken_link: 'That link doesn\'t open. Check it, or paste the text instead.',
      private_address: 'That link goes to a private address, so this site won\'t open it. Paste the text instead.',
      paywalled: 'That page is behind a paywall, so only part of it can be read. If you can open it, paste the text instead.',
      needs_login: 'That page needs a login. If you can open it, paste the text instead.',
      blocked: 'That site doesn\'t let this one read its pages. Paste the text instead.',
      no_text: 'No readable text was found there. Paste the text instead.',
      wrong_type: 'That kind of file can\'t be read here. Paste the text instead.',
      google_search: 'That is a page of search results. Open the result you want and paste its link.',
      scanned_pdf: 'That PDF is made of pictures, so it has no text to read. Paste the text instead.',
      locked_pdf: 'That PDF is locked with a password. Paste the text instead.',
      broken_pdf: 'That PDF can\'t be opened. Paste the text instead.',
      not_a_video: 'That is a channel or a playlist. Paste the link to one video.',
      video_unreadable: 'That video can\'t be watched from here. It may be private, unlisted or removed. Paste its transcript instead.',
      video_too_long: 'That video took too long to watch. Paste its transcript instead.',
      video_busy: 'Video links have reached their limit for now. Try later, or paste the transcript.',
      video_off: 'YouTube links aren\'t switched on yet. Paste the video\'s transcript instead.',
      visitor_limit: 'You\'ve used all {limit} summaries for today. Come back tomorrow.',
      site_limit: 'This site has done all its summaries for today. Come back tomorrow.',
      too_many_tries: 'That\'s a lot of tries for one day. Come back tomorrow.',
      claude_busy: 'Claude is busy right now. Try again in a minute.',
      claude_declined: 'Claude declined to summarize that. Try a different source.',
      claude_failed: 'The summary didn\'t come out right. Try again.',
      out_of_budget: 'This site has used up its budget for now. Please come back later.',
      not_set_up: 'This site isn\'t switched on yet. Its owner still needs to add the Claude key.',
      owner_fix: 'This site needs a fix from its owner. Please come back later.',
      timeout: 'That took too long. Try again, or paste the text instead.',
      offline: 'You seem to be offline. Check your connection and try again.',
      unknown: 'Something went wrong. Try again.',
    },
  },


  // ── THE SUMMARIZER ─────────────────────────────────────────────────────────

  summarizer: {
    // Which Claude model writes the bullets.
    claudeModel: 'claude-sonnet-5-6',

    // How hard Claude thinks first: 'low', 'medium' or 'high'.
    // Higher is slower and costs more.
    effort: 'medium',

    // Which Google model watches YouTube videos.
    geminiModel: 'gemini-helium',

    // How many summaries one visitor can make in a day.
    perVisitorPerDay: 10,

    // How many summaries all visitors together can make in a day.
    // This protects your wallet if the site suddenly gets popular.
    everyonePerDay: 100,

    // The longest text it accepts, in characters (letters, spaces and all).
    // 300000 is about 50,000 words, or a 170-page book. Higher costs more.
    longestText: 300000,

    // The name this site gives when it opens a page. Some sites, such as
    // Wikipedia, like to see a web address here so they can contact you, for
    // example: 'SummaryReader/1.0 (+https://your-site.example)'
    readerName: 'SummaryReader/1.0',
  },


  // ── COLORS ─────────────────────────────────────────────────────────────────
  //  Colors are written as codes like '#F4B860'. To pick one, search Google for
  //  "color picker" and copy the code that starts with #.

  colors: {
    text: '#F3EFE6',          // Almost all words: a soft off-white.
    background: '#05060B',    // Deep space, behind everything: near black.
    accent: '#F2B45C',        // The one warm gold, used for buttons and bullets.
  },


  // ── FONTS ──────────────────────────────────────────────────────────────────

  // These two fonts come with the site. To use others, pick them at
  // fonts.google.com and write their names here exactly as Google does.
  fonts: {
    headline: 'Archivo',      // The big headline font.
    body: 'Hanken Grotesk',   // Everything else.
  },


  // ── MOVEMENT ───────────────────────────────────────────────────────────────

  motion: {
    // How long the opening journey is, in screens of scrolling. 2 to 3 is best.
    introLength: 2.6,

    // How fast the clouds drift. 1 is normal, 0.5 is half speed, 2 is double.
    cloudSpeed: 1,

    // How many stars a strong computer shows. Phones and slower computers
    // automatically show fewer.
    stars: 24000,

    // How strongly stars move away from the cursor. 0 turns it off, 1 is
    // normal, 2 is twice as strong.
    starPush: 1,
  },
};
