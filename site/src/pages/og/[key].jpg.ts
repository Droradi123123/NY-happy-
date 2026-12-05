/** The share image cards (lib/ogCards.ts), rendered once per build. */
import type { APIRoute } from 'astro';
import { ogCards, type Card } from '../../lib/ogCards';
import { cardJpeg } from '../../lib/ogRender.mjs';

export async function getStaticPaths() {
  return [...(await ogCards()).values()].map((c) => ({ params: { key: c.key }, props: { card: c.card } }));
}

export const GET: APIRoute = async ({ props }) => {
  const jpg = await cardJpeg((props as { card: Card }).card);
  return new Response(new Uint8Array(jpg), { headers: { 'Content-Type': 'image/jpeg' } });
};
