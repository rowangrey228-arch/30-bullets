import { SiteError } from '../errors.js';
import { amountOf, proseIn } from './amounts.js';

// Traces of a check that only lets browsers through, in a page's code and in its words.
const CHECK_CODE = /_cf_chl_opt|cf-error-details|captcha-delivery\.com|px-captcha|_Incapsula_Resource|awsWafCookieDomainList|gokuProps|anubis_challenge|sec-if-cpt-container|KPSDK|js_challenge|hcaptcha\.com|g-recaptcha|cf-turnstile|name="solution"|\/_fs-ch-|rbzns/i;
const CHECK_WORDS = /just a moment\.\.\.|verify(?:ing)? (?:that )?you(?:'re| are) (?:a )?human|are you a robot|not a (?:ro)?bot\b|unusual traffic|(?:checking|verifying) your (?:browser|device)|bot check|security (?:check|verification)|security of your connection|enable (?:js|javascript) and|access (?:is |has been )?(?:denied|blocked)|you have been blocked|identified as automated|automated (?:access|requests|queries)|request (?:was |has been )?(?:blocked|rejected|unsuccessful)|url was rejected|pardon our interruption|captcha|content ?licensing/i;

const LOGIN_ADDRESS = /(?:^|[/._-])(?:log-?in|sign-?in|sso|authwall|oauth2?|accounts\.google)(?:$|[/._-])/i;
const CONSENT_ADDRESS = /consent|cookie-?wall|privacy-?(?:gate|wall)/i;
const COOKIE_WORDS = /cookie|tracking|personal data|IP address/i;
const CONSENT_WORDS = /consent|privacy|partner|purpose|preferences|advertis|einwillig|datenschutz|zweck|werbung|confidentialit|finalit|publicit|privacidad|toestemming|samtyck|samtykk/i;
const LOGIN_TITLE = /^(?:(?:sign|log)[ -]?in(?:to)?\b|anmelden\b|connexion\b|iniciar sesión|accedi\b|ログイン|登录|登入|로그인|вход)/im;
const SWITCH_WORDS = 'enabl|(?:turn|switch)(?:ed)? o(?:n|ff)|requir|need|without|disabl|aktivier|\\bactiv|habilit|abilit|включ|有効|启用|啟用';
const SCRIPT_NOTICE = new RegExp(`(?:${SWITCH_WORDS})[^.\\n]{0,40}javascript|javascript[^.\\n]{0,40}(?:${SWITCH_WORDS})`, 'i');
// What web programs say to a browser they don't know, such as "This browser is no longer supported".
const BROWSER_WORDS = /\b(?:your|this|supported|unsupported|different|modern|newer) browsers?\b/i;
const TROUBLE_WORDS = /support|unable|updat|upgrad|out of date|outdated|switch|try again/i;
const GONE_WORDS = /\b404\b|not found|no longer (?:available|exists)|doesn't exist|nicht gefunden|introuvable|no encontrada|não encontrada|non trovata|niet gevonden|見つかりません|找不到|не найдена/i;

// Lines such as "scan_012.jpg" and "35.3K" fill a page about a download, but say nothing.
const IS_FILE_OR_NUMBER = /^(?:\S+\.\w{3,4}|[\d.,]+\w?)$/;

/** Explains an answer that says it isn't the page, such as "404 Not Found". */
export function problemWith(status, html, wholePage) {
  if (status >= 200 && status < 300) return null;
  // Sites send their "are you a robot" page with all sorts of numbers, so look at the page first.
  if (isBotCheck(html, wholePage)) return new SiteError('blocked');
  if ([403, 405, 406, 429, 451, 999].includes(status)) return new SiteError('blocked');
  if (status === 401) return new SiteError('needs_login');
  if (status === 402) return new SiteError('paywalled');
  return new SiteError('broken_link');
}

/**
 * Finds out whether the page only stands in front of the real one. These signs
 * appear on normal pages too, so they only count when there is little to read.
 */
export function findWall({ text, wholePage, html, title, isOneArticle, asksPassword, asksEmail, url, askedUrl, number }) {
  const prose = proseIn(text);
  const place = `${url.hostname}${url.pathname}`;
  const movedTo = (pattern) => pattern.test(place) && !pattern.test(`${askedUrl.hostname}${askedUrl.pathname}`);

  if (prose < 3000 && movedTo(LOGIN_ADDRESS)) return 'needs_login';
  if (prose < 3000 && movedTo(CONSENT_ADDRESS)) return 'blocked';
  if (isNotice(text, COOKIE_WORDS, CONSENT_WORDS)) return 'blocked';
  // Checks for robots ask for JavaScript too, so they come first.
  if (prose < 600 && isBotCheck(html, `${title}\n${wholePage}`)) return 'blocked';
  if (prose < 600 && isNotice(text, SCRIPT_NOTICE)) return 'no_text';
  if (prose < 600 && !isOneArticle && isNotice(text, BROWSER_WORDS, TROUBLE_WORDS)) return 'no_text';
  if (prose < 600 && GONE_WORDS.test(title)) return 'broken_link';
  if (prose < 300 && asksPassword) return 'needs_login';
  if (prose < 600 && asksEmail && LOGIN_TITLE.test(title)) return 'needs_login';
  // The last part of a long article may well be short.
  return number === 1 && hasTooLittle(text, prose) ? 'no_text' : null;
}

function isBotCheck(html, wholePage) {
  return amountOf(wholePage) < 3000 && (CHECK_CODE.test(html) || CHECK_WORDS.test(wholePage));
}

/** True for a short text that is mostly about cookies, or about switching something on. */
function isNotice(text, ...signs) {
  if (text.length > 5000) return false;
  const lines = text.split('\n').filter((line) => line.length > 80);
  const notices = lines.filter((line) => signs.every((sign) => sign.test(line)));
  return notices.length > lines.length / 2;
}

function hasTooLittle(text, prose) {
  const lines = text.split('\n').filter((line) => line && !IS_FILE_OR_NUMBER.test(line));
  const amount = amountOf(lines.join('\n'));
  if (amount < 200 || (amount < 1000 && prose < 250)) return true;
  // A few sentences that stop with three dots are the start of something longer.
  const lastProse = lines.findLast((line) => amountOf(line) >= 80) ?? '';
  return prose < 1000 && /(?:…|\.\.\.)[\])]?$/.test(lastProse);
}
