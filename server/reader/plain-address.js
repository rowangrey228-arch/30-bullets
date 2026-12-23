// Labels that shops, newsletters and social sites add to follow a visitor around.
const TRACKING = /^(?:utm_|at_(?:medium|campaign|format|link|ptr|bbc|custom)|mc_|pk_|mtm_|hsa_|_hs|vero_|oly_|ga_|_ga|__twitter|fb_)|^(?:fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|yclid|twclid|ttclid|igshid?|igsh|si|smid|smtyp|cmpid|cmp|ncid|icid|ocid|ito|mkt_tok|ref_src|ref_url|srsltid|usqp|amp_js_v|wt\.mc_id|mbid|sref|ftag|sh)$/i;

/** The address of a page without tracking labels and without a spot to jump to. */
export function plainAddress(url) {
  const plain = new URL(url);
  plain.hash = '';
  const names = [...new Set(plain.searchParams.keys())].filter((name) => TRACKING.test(name));
  // Touching the parameters rewrites all of them, so leave them alone when there is nothing to remove.
  for (const name of names) plain.searchParams.delete(name);
  return plain.href;
}
