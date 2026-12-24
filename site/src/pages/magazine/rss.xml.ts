/** The magazine as an RSS feed (Google Discover's Follow button, readers, aggregators): every live article. */
import type { APIRoute } from 'astro';
import { magArticles, magPath, MAG_NAME, MAG_PATH } from '../../lib/magazine';
import { SITE } from '../../lib/seo';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rfc822 = (d: string) => new Date(`${d}T12:00:00Z`).toUTCString();

export const GET: APIRoute = () => {
  const list = magArticles();
  const items = list.map((a) => `    <item>
      <title>${esc(a.title)}</title>
      <link>${SITE}${magPath(a)}</link>
      <guid isPermaLink="true">${SITE}${magPath(a)}</guid>
      <description>${esc(a.description)}</description>
      <category>${esc(a.category)}</category>
      <pubDate>${rfc822(a.published)}</pubDate>
    </item>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(MAG_NAME)}</title>
    <link>${SITE}${MAG_PATH}</link>
    <atom:link href="${SITE}${MAG_PATH}/rss.xml" rel="self" type="application/rss+xml" />
    <description>Plans for what is happening in New York City, with every date and price from the official source.</description>
    <language>en-us</language>
${list[0] ? `    <lastBuildDate>${rfc822(list[0].updated)}</lastBuildDate>\n` : ''}${items}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
