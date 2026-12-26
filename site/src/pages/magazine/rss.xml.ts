/** The magazine as an RSS feed (Google Discover's Follow button, readers, aggregators): every live article. */
import type { APIRoute } from 'astro';
import { magArticles, magPath, magPhoto, magPublished, magUpdated, MAG_NAME, MAG_PATH } from '../../lib/magazine';
import { SITE } from '../../lib/seo';
import { EDITOR } from '../../lib/site';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rfc822 = (d: string) => new Date(d).toUTCString();

export const GET: APIRoute = () => {
  const list = magArticles();
  // Dec 26, 2026: the lead photo and the byline travel with every item (what a feed card shows)
  const items = list.map((a) => { const og = magPhoto(a.hero)?.og; return `    <item>
      <title>${esc(a.discover_title ?? a.title)}</title>
      <link>${SITE}${magPath(a)}</link>
      <guid isPermaLink="true">${SITE}${magPath(a)}</guid>
      <description>${esc(a.description)}</description>
      <category>${esc(a.category)}</category>
      <dc:creator>${esc(EDITOR?.name ?? 'The YaY NYC team')}</dc:creator>
      <pubDate>${rfc822(magPublished(a))}</pubDate>${og ? `
      <media:content url="${SITE}${og}" medium="image" type="image/jpeg" width="1200" height="675"><media:description>${esc(a.hero!.alt)}</media:description></media:content>` : ''}
    </item>`; }).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${esc(MAG_NAME)}</title>
    <link>${SITE}${MAG_PATH}</link>
    <atom:link href="${SITE}${MAG_PATH}/rss.xml" rel="self" type="application/rss+xml" />
    <description>Plans for what is happening in New York City, with every date and price from the official source.</description>
    <language>en-us</language>
${list[0] ? `    <lastBuildDate>${rfc822(magUpdated(list[0]))}</lastBuildDate>\n` : ''}${items}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
