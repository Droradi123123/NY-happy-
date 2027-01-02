/**
 * What a bar page says in words (Jan 2, 2027). The stored text was written from the record, field by field, so much of
 * it reported the record: which link exists, which tags are set, the hours again without the hours. This keeps only
 * what a drinker can use: where it is, what kind of place, what is discounted. Nothing is added to the stored text
 * beyond joining words, and a page with nothing left to say has no About block.
 */
import { DAYS, DAY_NAME, dealLabel, handNumbers, perDay, sentences, windowLabel, type Bar, type Day, type PageCopy } from './data';
import { narrates } from './barNarration.mjs';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, '');
const upper = (s: string) => s.replace(/^[a-z]/, (c) => c.toUpperCase());

/** the useful half of a sentence, without the half that reads out a field */
function trimmed(s: string): string {
  const out = s
    .replace(/^Listed under [^,]+ cuisine, /, '')
    .replace(/,? and (a|the|its) (website|booking link|reservation link|[A-Z]\w+ link)[^.,]*(?=\.)/i, '')
    .replace(/, and (the )?(page|listing|price range|it is also tagged|tags|there is no|no (booking|reservation))\b[^.]*(?=\.)/i, '')
    .replace(/, and [^,.]+ (is|are) (one of|among|in) (its|the) tags(?=\.)/i, '')
    .replace(/, (and |also )?tagged (for|as|with) [^,.]+(?=,? (is|sits|at|on|has)\b|\.)/i, '')
    .replace(/(?:,| and) ?(with|carries) an? [\w-]+( and [\w-]+)? tags?(?=\.)/i, '')
    .replace(/\b(is|are) (listed|filed|categorized|classified|described|billed) as (both )?(an?) /i, '$1 $3$4 ')
    .replace(/\b(counts|works|operates) as (an?) /i, 'is $2 ')
    .replace(/\bserves the ([A-Z][\w' ]+) area as (an?) /, 'is $2 $1 ')
    .replace(/\bis listed under (.+?) cuisine\b/i, 'serves $1 food')
    .replace(/^(Deals|The deals|Listed (items|offers|deals)|Named (items|offers|deals))( (named|listed) for (it|the \S+ happy hour))?(: | are | include )/i, (_m, ...g) => `The deals${/include/.test(g[6]) ? ' include ' : ' are '}`)
    .replace(/\b(the|that|those) ((?:one|two|three|four|only) )?(named|listed) (food |drink )?(offer|deal|item|drink)(s?)\b/i, '$1 $2$4deal$6')
    .replace(/\bthe ((?:one|two|three|four|only) )?(offers?|deals?|items?) (named|listed)\b/i, (_m, n, w: string) => `the ${n ?? ''}deal${w.endsWith('s') ? 's' : ''}`)
    .replace(/\b(are|is) (all )?(named|listed) (at set prices )?(in|on|for) (the .* happy hour)( list)?(?=[.,])/i, '$1 $2$4on $6')
    .replace(/^The deals? (are|is) (a deal|deals) on /i, 'The deal is on ')
    // "runs on weekdays, from the afternoon into the evening, and lists X": the hours are in the table above
    .replace(/\bhappy hour (runs?|is|comes|applies)\b[^.]*?,? and (it )?(covers|lists|includes|names|features|discounts)\b/i, 'happy hour $3')
    .replace(/, (which|held|and it) (runs?|applies|is held)?[^,.]*\b(every day|seven days a week|weekdays|(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day (through|to) \w+day)\b[^.]*(?=\.)/i, '')
    .replace(/, (on )?weekdays only(?=\.)/i, '')
    .replace(/\ba (?=Upper|East|Astoria|Old)/, 'an ')
    .replace(/\s+([.,])/g, '$1');
  // a cut that leaves a sentence hanging is no cut at all
  return /\b(is|are|and|with|at|by|in|on|of|the|a|an|where|for)\.$/i.test(out) ? '' : upper(out);
}
// the words of a record being read out; "the happy hour lists" and "covers" are how people talk about a menu
const READOUT = /\b(listed|listing|named|tags?|tagged|labels|published|publish(es)?|posted|page|on file|according|category|details|specifics|stated|itemi[sz]ed|label|detail|description|cuisine list|on record|among its cuisines|price tier)\b|\bdeals? (is|are) food\.|\bno (other )?(deals?|offers?|drinks?|food)\b|\bask (at|the) |\bcheck /i;

// words that carry no news on a page that already shows the hours table, the address and the subway
const KNOWN = new Set(('a an the and or of on in at to from for by with its it is are was be as this that these there here which where who when while you your will find has have had '
  + 'happy hour hours runs run running window windows daily day days every week weekday weekdays weekend weekends weeknight weeknights included including only all both each one two three four five six seven eight nine ten eleven twelve '
  + 'monday tuesday wednesday thursday friday saturday sunday morning midday noon afternoon afternoons evening evenings night nights late early earlier later latest longer shorter long short until close closing opening open before after into through between '
  + 'starts start starting ends end ending begins beginning finishes finishing lasts held holds hold serves offers offer scheduled schedule set times time session sessions part plan around since applies apply comes come kept keeps same separate second first another own share shares '
  + 'bar pub restaurant spot place venue sits located home address number street avenue road boulevard place st ave rd blvd broadway floor corner side block west east north south manhattan brooklyn queens bronx staten island new york city nyc '
  + 'subway station stations stop stops train trains line lines minute minutes walk walking foot away about nearest closest served serving service door just only right near off short take then get there reach reached leaves puts setting look pull up works can also not no out so look listed lists list little beyond more than most usual pattern left can found area guide easy stands setting side two-minute part name kind specialty focus draw theme cooking food cuisine cooks serve dining kind know rail covering whole uptown downtown midtown village upper lower american beyond options riders use getting means approach expect stroll over new soho noho nolita tribeca chelsea harlem astoria williamsburg bushwick greenpoint gowanus gramercy flatiron sunnyside bowery kips bay hill slope heights').split(' '));
const words = (s: string) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);

// what a sentence about the deal may name, and what the record has to hold for it
const THINGS: [RegExp, RegExp][] = [
  [/\b(beers?|drafts?|draughts?|pints?|lagers?|ipas?|bucket)\b/, /beer|draft|draught|pint|lager|ipa|ale|pils|bud|miller|modelo|corona|tap|can|bottle|cerveza|brew/],
  [/\b(wines?|ros[eé]|prosecco|bubbles|champagne)\b/, /wine|rose|prosecco|bubbl|champagne|glass|red|white|cava|sparkling|sauvignon|pinot|vino/],
  [/\bcocktails?\b/, /cocktail|martini|margarita|negroni|spritz|mule|fashioned|highball|mojito|daiquiri|manhattan|sour|paloma|aperol|drink/],
  [/\b(well|rail|spirits?|liquor)\b/, /well|rail|spirit|liquor|mixed|vodka|gin|drink/],
  [/\bmartinis?\b/, /martini/], [/\bmargaritas?\b/, /marg/], [/\bsangrias?\b/, /sangria/], [/\bspritz(es)?\b/, /spritz|aperol/],
  [/\bnegronis?\b/, /negroni/], [/\bsake\b/, /sake/], [/\bshots?\b/, /shot/], [/\bmojitos?\b/, /mojito/], [/\baperol\b/, /aperol/],
  [/\boysters?\b/, /oyster/], [/\bwings?\b/, /wing/], [/\btacos?\b/, /taco/], [/\bsliders?\b/, /slider/], [/\bburgers?\b/, /burger/], [/\bfries\b/, /fries|frites/],
  [/\bnachos?\b/, /nacho/], [/\bpizzas?\b/, /pizza|pie|slice/], [/\bflatbreads?\b/, /flatbread/], [/\bdumplings?\b/, /dumpling/], [/\bempanadas?\b/, /empanada/],
];
const DEALISH = /happy hour|\bdeals?\b|\boffers?\b|discount|money off|\bcovers?\b|\bcovered\b|\bnamed\b|reduced|set.price|\blists?\b|\blisted\b|\bprices?\b/i;

/** the stored text with only the sentences that hold up against the record and tell the reader something */
export function barAbout(copy: PageCopy | null, b: Bar): { h: string | null; paras: string[] }[] {
  if (!copy) return [];
  const deal = dealLabel(b);
  const prices = new Set(b.offers.map((o) => o.dollars).filter((x): x is number => x !== null));
  const record = norm([...b.offers.map((o) => `${o.item} ${o.price}`), b.drinksDeal ?? '', b.foodDeal ?? '', b.twoForOne ? '2-for-1 drinks' : ''].join(' '));
  // the name stands as one character while sentences are split and read ("Isla & Co." is not the end of one)
  const NAME = '\uE000';
  const nameRe = new RegExp(esc(b.name).replace(/['’`]/g, "['’`]"), 'g');
  const bare = (s: string) => s.replace(/\uE000(['’]s)?/g, ' ');
  const own = new Set(words(`${b.name} ${b.hood} ${b.borough ?? ''} ${b.address ?? ''} ${b.subway ? `${b.subway.station} ${b.subway.lines.join(' ')}` : ''} ${b.cuisine ?? ''}`));
  const news = (s: string) => words(bare(s)).some((w) => w.length > 2 && !KNOWN.has(w) && !own.has(w) && !/\d/.test(w));
  const place = (s: string) => /\b(station|subway|trains?|walk|on foot|Avenue|Street|St|Ave|Broadway|Road|Place|Square|Boulevard)\b/.test(bare(s));
  const has = (d: Day) => b.days.includes(d);
  /** every day a sentence names is a day the record has */
  const daysHold = (s: string) => {
    if (b.doubt === 'hours') return false;
    if (/\b(every day|seven days|all week|daily)\b/i.test(s) && b.days.length !== 7) return false;
    if (/\bweekdays?\b/i.test(s) && (!DAYS.slice(0, 5).every(has) || has('sat') || has('sun'))) return false;
    if (/\bweekends?\b/i.test(s) && !(has('sat') && has('sun'))) return false;
    for (const m of s.matchAll(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*day (?:through|to) (Mon|Tue|Wed|Thu|Fri|Sat|Sun)/g)) {
      const i = DAYS.indexOf(m[1].toLowerCase() as Day), j = DAYS.indexOf(m[2].toLowerCase() as Day);
      for (let k = i; ; k = (k + 1) % 7) { if (!has(DAYS[k])) return false; if (k === j) break; }
    }
    return [...s.matchAll(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*days?\b/g)].every((m) => has(m[1].toLowerCase() as Day));
  };
  const WHEN = /\b(every day|daily|seven days|all week|weekdays?|weekends?|(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)days?|morning|midday|noon|afternoons?|evenings?|nights?|windows?|schedules?|starts?|ends?)\b/i;
  const holds = (s: string) => {
    const t = bare(s);
    const named = THINGS.filter(([w]) => w.test(norm(t)));
    if (WHEN.test(t) && (!named.length || !daysHold(t))) return false;
    if (!DEALISH.test(t)) return true;
    return !!deal && named.every(([, rec]) => rec.test(record));
  };
  let informative = false;
  const part = (text: string) => text.split(/\n\s*\n/).map((para) => {
    let gap = false, first = true;
    const kept: string[] = [];
    for (const raw of sentences(para.trim().replace(nameRe, NAME))) {
      let s = trimmed(raw);
      const isNews = news(s);
      const bad = !s || /^The deals? (is|are) [\w' ]{1,24}\.$/.test(s) || (!isNews && !kept.length && !s.includes(NAME) && !/\bis at\b/.test(s)) || narrates(s) || READOUT.test(bare(s)) || handNumbers(s, prices, b.days.length === 7) || /\b(reserv|book(ed|ing)?\b|website|this page)/i.test(s) || (!isNews && !place(s)) || !holds(s);
      if (bad) { gap = true; continue; }
      // a sentence that leaned on a dropped one is re-anchored, or goes too
      if (gap || first) {
        if (/^It (covers|lists|includes|pairs|discounts|names)\b/.test(s)) s = s.replace(/^It/, 'The happy hour');
        else if (/^It (sits|serves|is (at|in|on|an?( [\w-]+){0,4} (bar|pub|gastropub|restaurant)))\b/.test(s)) s = s.replace(/^It/, NAME);
        else if (/^(It|That|This|They|These|Those|Both|The (other|late|early))\b/.test(s)) { gap = true; continue; }
      }
      if (isNews) informative = true;
      kept.push(s); gap = false; first = false;
    }
    return kept.join(' ').replaceAll(NAME, b.name);
  }).filter(Boolean);
  const out = [{ h: null as string | null, paras: part(copy.intro) }, ...copy.sections.filter((x) => !/getting there|when /i.test(x.h)).map((x) => ({ h: x.h as string | null, paras: part(x.body) }))].filter((x) => x.paras.length);
  // an address and a subway stop alone are already under "Before you go", a lone line about the deal is the menu below
  const size = out.flatMap((x) => x.paras).join(' ').split(/\s+/).length;
  return informative && size >= 18 ? out : [];
}

// the record's drink/food split is read from menu text and is not always right ("Riesling" under food): an answer about
// food names only what is food beyond doubt
const FOOD = /\b(oysters?|clams?|mussels|shrimp|calamari|squid|octopus|tuna|salmon|fish|ceviche|crab|lobster|wings?|drumettes|chicken|pork|beef|lamb|duck|steak|ribs?|bacon|sausages?|meatballs?|burgers?|sliders?|hot ?dogs?|sandwich(es)?|tacos?|nachos?|quesadillas?|guacamole|guac|salsa|chips|empanadas?|taquitos?|burritos?|fries|frites|tots|rings|poppers|pretzels?|pizzas?|flatbreads?|bread|toast|bruschetta|crostini|focaccia|cheese|charcuterie|olives?|hummus|falafel|pita|salad|dumplings?|gyoza|bao|buns?|edamame|sushi|rolls?|tempura|skewers?|yakitori|satay|noodles|rice|arancini|croquetas?|croquettes|tapas|bites|snacks?|apps|appetizers?|starters|small plates|mac|pasta|soup|mushrooms?|cauliflower|brussels|avocado|artichokes?|deviled eggs?|popcorn|dessert|food)\b/i;
const DRINKISH = /\b(beers?|ales?|ipa|lager|pilsner|stout|wines?|ros[eé]|prosecco|sauvignon|cocktails?|margaritas?|martinis?|sour|shots?|pints?|drafts?|liquor|drinks?|flights?)\b/i;
export const isFood = (item: string) => FOOD.test(item) && !DRINKISH.test(item);

export const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
/** ["mon", ..., "fri"] as "Monday to Friday" */
function dayNames(days: Day[]): string {
  if (days.length === 7) return 'every day';
  const runs: Day[][] = [];
  for (const d of DAYS) { if (!days.includes(d)) continue; const last = runs[runs.length - 1]; if (last && DAYS.indexOf(last[last.length - 1]) === DAYS.indexOf(d) - 1) last.push(d); else runs.push([d]); }
  return list(runs.flatMap((r) => (r.length > 2 ? [`${DAY_NAME[r[0]]} to ${DAY_NAME[r[r.length - 1]]}`] : r.map((d) => DAY_NAME[d]))));
}
const when = (l: string) => l.replace(/^open to /, 'until ').replace(/\band open to /g, 'and until ').replace(/(\d(?:am|pm)?)\s*–\s*(?=\d)/g, '$1 to ');

/** questions people ask before going whose answer is not already printed above them in the same words */
export function barFaq(b: Bar, copy: PageCopy | null): { q: string; a: string }[] {
  const out: { q: string; a: string }[] = [];
  if (b.doubt !== 'hours' && b.windows.length) {
    const day = new Map(perDay(b).map((d) => [d.day, d.label ? when(d.label) : null]));
    const sat = day.get('sat'), sun = day.get('sun');
    out.push({ q: `Is there happy hour at ${b.name} on weekends?`, a: sat && sun ? (sat === sun ? `Yes, Saturday and Sunday, ${sat}.` : `Yes: Saturday ${sat}, Sunday ${sun}.`)
      : sat || sun ? `On ${sat ? `Saturday only, ${sat}` : `Sunday only, ${sun}`}.`
      : `No, it runs ${dayNames(b.days)}.` });
    // a second window after 9pm, not one that starts in the afternoon and runs on
    const late = b.windows.filter((w) => w.start && /^(2[1-3]|0?[0-4]):/.test(w.start));
    if (late.length) out.push({ q: `Is there a late-night happy hour at ${b.name}?`, a: `Yes, ${late.map((w) => `${dayNames(w.days)}, ${when(windowLabel(w))}`).join('; ')}.` });
  }
  if (b.dealKnown && !b.doubt) {
    const food = b.offers.filter((o) => isFood(o.item));
    if (food.length) out.push({ q: `Does the happy hour at ${b.name} include food?`, a: `Yes: ${list(food.slice(0, 4).map((o) => `${/^food$/i.test(o.item) ? 'food' : o.item} (${o.price})`))}${food.length > 4 ? `, and ${food.length - 4} more in the menu on this page` : ''}.` });
    else if (b.foodDeal && !b.offers.length) out.push({ q: `Does the happy hour at ${b.name} include food?`, a: `Yes, food is ${b.foodDeal}.` });
    else if (b.offers.length && !b.hasFood && !b.foodDeal && b.offers.every((o) => o.kind === 'drink' && !FOOD.test(o.item))) out.push({ q: `Does the happy hour at ${b.name} include food?`, a: 'We found only drinks on its happy hour menu. Ask the bar before you go if you plan to eat.' });
  }
  if (b.barOnly) out.push({ q: `Can I get the happy hour at a table at ${b.name}?`, a: 'No, its own page says the happy hour is at the bar only.' });
  else if (b.booking) out.push({ q: `Can I book a table at ${b.name}?`, a: 'Yes, online. Ask whether the happy hour prices apply at a table: some places keep them to the bar.' });
  const prices = new Set(b.offers.map((o) => o.dollars).filter((x): x is number => x !== null));
  for (const f of copy?.faq ?? []) if (!/^(when|where|what (days|time|subway))\b/i.test(f.q) && !narrates(f.a) && !handNumbers(f.a, prices, b.days.length === 7)) out.push(f);
  return out;
}
