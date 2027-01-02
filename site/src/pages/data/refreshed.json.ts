/** /data/refreshed.json: for each indexable page, the day its data was last read at the source. scripts/indexnow.mjs
 *  resends pages by it; the sitemaps' lastmod is the day the content changed (lib/sitemap.ts Row). */
import { sitemapRows } from '../../lib/sitemap';

export async function GET() {
  const rows = (await sitemapRows()).map(([u, mod, read]) => [u, read ?? mod]).filter(([, d]) => d);
  return new Response(JSON.stringify(Object.fromEntries(rows)), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
