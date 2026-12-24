// Labels that shops, newsletters and social sites add to follow a visitor around.
const TRACKING = /^(?:utm_|at_(?:medium|campaign|format|link|ptr|bbc|custom)|mc_|pk_|mtm_|hsa_|_hs|vero_|oly_|ga_|_ga|__twitter|fb_)|^(?:fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|yclid|twclid|ttclid|igshid?|igsh|si|smid|smtyp|cmpid|cmp|ncid|icid|ocid|ito|mkt_tok|ref_src|ref_url|srsltid|usqp|amp_js_v|wt\.mc_id|mbid|sref|ftag|sh)$/i;

/** The address of a page without tracking labels and without a spot to jump to. */
export function plainAddress(url) {
  const plain = withoutLabels(url, (name) => TRACKING.test(name));
  plain.hash = '';
  return plain.href;
}

/** A copy of an address without the parameters that `isLabel` picks out, taken off in one go. */
export function withoutLabels(url, isLabel) {
  const plain = new URL(url);
  const all = [...plain.searchParams];
  const kept = all.filter(([name]) => !isLabel(name));
  // Touching the parameters rewrites all of them, so leave them alone when there is nothing to remove.
  if (kept.length < all.length) plain.search = new URLSearchParams(kept);
  return plain;
}
