/** Numbers for a page's opening lines, computed from the data at build time (the number on the screen is the number in the data). */
import { dealLabel, type Bar } from './data';

// Jan 2, 2027: the "cheapest drink" a page leads with. The records have no flag for a conditional price, so the item's
// own words decide: an add-on, a price that needs another order, or a food item that only names a drink ("Tacos with a
// drink (last hour of the night)", "Well shot (with any beer)", "Add house shot", "Oysters with Cocktail Sauce")
const CONDITIONAL = /\bwith (?:a|an|any|every|each|your|the|purchase)\b|\b(?:when|if) you\b|^\s*add\b|\badd[- ]?ons?\b|\bpurchase\b|\bpaired with\b|\blast hour\b|\bminimum\b/i;
const FOOD = /\b(?:tacos?|oysters?|shrimp|antipast[io]|pintxos|burgers?|sandwich(?:es)?|wings?|fries)\b/i;
/** the lowest price of a drink sold on its own, as the bar publishes it (null: none) */
export function headlineDrink(b: Bar): number | null {
  if (b.cheapestDrink === null) return null;
  const gone = new Set((b.recheck?.missing ?? []).map(Number));
  const xs = b.offers.filter((o) => o.kind === 'drink' && o.dollars !== null && !gone.has(o.dollars) && !CONDITIONAL.test(o.item) && !FOOD.test(o.item)).map((o) => o.dollars!);
  return xs.length ? Math.min(...xs) : null;
}
/** "748 bars, 506 with the deal spelled out": the claim a list may make about its bars */
export const dealCount = (s: { n: number; deals: number }, where = '') => `${plural(s.n, 'bar')}${where}${s.deals === 0 ? ' with happy hour times' : s.deals === s.n ? ', each with the deal spelled out' : `, ${s.deals} with the deal spelled out`}`;

export function stats(bars: Bar[]) {
  const withPrice = bars.map((b) => ({ b, d: headlineDrink(b) })).filter((x): x is { b: Bar; d: number } => x.d !== null).sort((x, y) => x.d - y.d);
  const cheapest = withPrice[0] ?? null;
  return {
    n: bars.length,
    deals: bars.filter((b) => b.dealKnown).length,
    food: bars.filter((b) => b.hasFood).length,
    late: bars.filter((b) => b.late).length,
    weekend: bars.filter((b) => b.weekend).length,
    oysters: bars.filter((b) => b.oysters).length,
    cheapest: cheapest?.b ?? null,
    cheapestLabel: cheapest ? `$${Number.isInteger(cheapest.d) ? cheapest.d : cheapest.d.toFixed(2)} at ${cheapest.b.name}` : null,
    topDeals: bars.filter((b) => dealLabel(b)).slice(0, 3),
  };
}
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
