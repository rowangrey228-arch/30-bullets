import { proseIn } from './amounts.js';

// What sites write where a free sample ends: what they ask for, joined with what it opens.
// A plain "Subscribe" button is not enough, because open articles have those too.
const ASK = '(?:subscri|\\bsign(?:ing)? (?:in|up)|\\blog ?in|\\bregist(?:er\\b|ering|ration|ered (?:user|reader|member))'
  + '|(?<!into )account(?! of)|membership|\\bmembers(?= only| can)|\\bjoin (?:now|today)|(?:\\ba|for|our) (?:(?:registered|premium|paid|paying) )?members?\\b(?! (?:of|state))'
  + '|(?:free|day|week|month|your) trial|trial (?:subscri|member)|purchase|\\bbuy\\b|\\bpay\\b)';
const READ = '(?:(?:continue|keep|finish) reading|(?:unlock|access|read|view) (?:the )?(?:full|whole|entire|complete|rest of (?:the|this)|this) '
  + '(?:article|story|post|text|report|content))';
// Both stand in one sentence. "Read this article before you buy a hive" asks for nothing, and neither does "If you want to buy one, keep reading".
const between = (most) => `(?:(?!\\b(?:before|if|how|who|which|when|here)\\b)[^\\n.]|\\.(?=\\S)){0,${most}}`;
const NOTICES = new RegExp([
  // English
  `${ASK}${between(60)}(?:\\b(?:to|and|or|can|you)|[:!|&–—-])\\s*${READ}`,
  `\\b${READ}${between(80)}(?:\\. (?:\\w+ ){0,2})?${ASK}`,
  'continue reading this post for free',
  '(?:article|story|post|content|page|column|newsletter|episode) is (?:\\w+ ){0,3}(?:for|to) (?:\\S+ ){0,4}(?:subscribers|members(?! of))',
  '(?:subscriber|member)s?[- ](?:only|exclusive) (?:article|story|content|post)',
  'unlock (?:the rest of )?this (?:article|story|post|piece|essay|interview|newsletter|content)',
  'preview of (?:subscription|premium|subscriber|member) content',
  'access through your institution|(?:rent|buy|purchase) (?:or buy )?this article|get full access to this article',
  "you(?:'ve| have) (?:reached|hit|used|read)[^\\n]{0,50}(?:article limit|free (?:article|stor|preview))",
  'while we (?:are checking your|verify) access',
  // German
  '(?:nur|exklusiv|ausschließlich) für (?:\\S+ ){0,2}(?:abonnent|mitglieder|registrierte)',
  '(?:\\babo|abonnieren|anmelden|registrieren|testen)[^\\n]{0,60}(?:weiterlesen|weiterzulesen)',
  '(?:weiterlesen|weiterzulesen)[^\\n]{0,60}(?:\\babo|anmelden|registrieren|testen)',
  'um (?:diesen|den) (?:\\S+ )?(?:artikel|text|beitrag) (?:\\S+ )?(?:zu lesen|lesen zu können)',
  // French
  'réservée?s? (?:à|aux) (?:nos |nos lecteurs |lecteurs )?abonnés|il vous reste [\\d.,]+ ?% de cet article',
  "(?:abonnez-vous|s'abonner|connectez-vous|inscrivez-vous)[^\\n]{0,60}(?:lire|continuer|poursuivre|la suite)",
  'pour (?:lire|continuer|poursuivre)[^\\n]{0,60}(?:abonn|connect|inscri)',
  // Spanish, Portuguese, Italian
  '(?:exclusivo|solo|sólo|reservado) para (?:suscriptores|socios|abonados)|para (?:seguir|continuar) leyendo',
  '(?:suscríb|regístr|inicia sesión)[^\\n]{0,60}(?:seguir|continuar|sigue) leyendo',
  '(?:exclusiv[oa]s?|só|somente|apenas|restrito) (?:para|a) assinantes|para continuar (?:lendo|a ler|a leitura)',
  'riservat[oaie] (?:agli|ai) (?:nostri )?(?:abbonati|sostenitori)|per (?:continuare a leggere|proseguire la lettura)',
  // Dutch, the Nordic languages, Polish, Russian
  '(?:alleen|exclusief|enkel) voor (?:abonnees|leden)|(?:endast|enbart|kun|bare) (?:för|for) (?:prenumeranter|abonnenter)',
  '(?:tylko|wyłącznie) dla (?:prenumeratorów|subskrybentów|abonentów)|(?:только|доступно) [^\\n]{0,25}(?:подписчик|по подписке)',
  // Japanese, Chinese, Korean, Arabic
  'この(?:記事|コンテンツ)は[^\\n]{0,20}(?:会員|有料)|残り\\s*[:：]?\\s*[\\d,]+\\s*(?:文字|字)|続きを(?:読む|お読みいただく)(?:には|ため)',
  '(?:訂閱|订阅|登入|登录|付費|付费|會員|会员)[^\\n]{0,15}(?:閱讀全文|阅读全文|繼續閱讀|继续阅读)',
  '(?:구독자|유료 ?회원) ?전용|للمشتركين فقط|اشترك [^\\n]{0,25}(?:لمتابعة|لقراءة|لمواصلة) القراءة',
].join('|'), 'i');

// Fewer letters than this next to such a notice is a sample, not an article.
const LONGEST_SAMPLE = 4000;
// Some free articles carry a sleeping notice, so a page that says it is free gets more trust.
const LONGEST_FREE_SAMPLE = 1500;

/**
 * True when the text is only a sample in front of a paywall. `wholePage` is all
 * the text on the page, because the notice can stand outside the article.
 */
export function isSample(text, wholePage, { isFree, words }) {
  const article = straight(text);
  const cut = article.search(NOTICES);
  if (cut < 0 && !NOTICES.test(straight(wholePage))) return false;

  // Some pages say how many words the whole article has. Languages without spaces can't be counted this way.
  const found = article.split(/\s+/).length;
  if (words && article.length < found * 15) {
    if (found > words * 0.8) return false;
    if (found < words * 0.5) return true;
  }

  // Only long paragraphs count after the notice. Short ones there are adverts and lists.
  const readable = cut < 0
    ? proseIn(article)
    : proseIn(article.slice(0, cut)) + proseIn(article.slice(cut), 200);
  return readable < (isFree ? LONGEST_FREE_SAMPLE : LONGEST_SAMPLE);
}

const straight = (text) => text.replaceAll('’', "'");
