/**
 * Jan 2, 2027: sentences on a bar page that describe our database instead of the bar ("No reservation link is
 * listed.", "Cocktails are among its tags"). Used twice: lib/barCopy.ts drops them from the stored text, and
 * scripts/verify-build.mjs fails the build if one reaches a bar page.
 */
export const NARRATION = [
  /\b(among|one of|in|part of) (its|the|their) tags\b|\btags (on|for|mention|point|cover|list|include)\b|\b(is|are|it's|also|page is) tagged\b|\btagged (for|as|with)\b|\bcuisine tags?\b/i,
  /\bno (reservation|booking|transit|website|menu)s?( link| stop| page)?\b[^.]{0,40}\b(is|are|on file|listed|provided|attached|published|available|link)\b|\bno (reservation|booking) link\b/i,
  /\b(reservation|booking|resy|opentable|website|web) ?(link|site)?\b[^.]{0,30}\b(is|are) (also )?(listed|linked|on file|on record|provided|attached|available|given)\b/i,
  /\b(on|in) (the|its|this) listing\b|\bthe (live )?(listing|record|page) (gives|names|shows|mentions|has|lists|covers|carries|notes|does not)\b|\bwhose listing\b/i,
  /\bon file for (the|this|it)\b|\b(is|are) on file\b|\bfiled (as|under)\b|\b(listed|classified|categori[sz]ed) (as an?|under)\b|\bcounts as an?\b|\blisted cuisine\b/i,
  /\blive (page|prices|hours|details|listing|schedule|menu)\b|\b(shown|listed|linked) (on|from) this page\b/i,
  /\bprice range (is|shows|on|sits|of)\b|\bdollar signs?\b/i,
  /\bdeals? (itself )?(is|are) not (published|listed|itemi[sz]ed|named|spelled)|\bpublish(es)? (the|its|those|only) (times|hours|schedule|days)\b|\bdoes not (publish|list|name) the deal\b/i,
  /\bdoes not score bars\b|\bWhat do reviews say\b/i,
];
export const narrates = (t) => NARRATION.some((re) => re.test(t));
