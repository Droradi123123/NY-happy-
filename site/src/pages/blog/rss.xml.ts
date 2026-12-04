/** The guides as an RSS feed (Dec 4, 2026). Google Discover's Follow button reads a site's RSS or Atom feed, and
 * readers and aggregators use it too. Every published guide this build has, newest update first. */
import type { APIRoute } from 'astro';
import { allGuides, blogPaths } from '../../lib/guides';
import { SITE } from '../../lib/seo';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rfc822 = (d: string) => new Date(`${d}T12:00:00Z`).toUTCString();

export const GET: APIRoute = async () => {
  const built = await blogPaths();
  const guides = (await allGuides()).filter((g) => g.status === 'published' && built.has(`/blog/${g.slug}`))
    .sort((a, b) => b.updated.localeCompare(a.updated) || a.slug.localeCompare(b.slug));
  const items = guides.map((g) => `    <item>
      <title>${esc(g.h1)}</title>
      <link>${SITE}/blog/${g.slug}</link>
      <guid isPermaLink="true">${SITE}/blog/${g.slug}</guid>
      <description>${esc(g.description)}</description>
      <pubDate>${rfc822(g.updated)}</pubDate>
    </item>`).join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>YaY NYC Guides</title>
    <link>${SITE}/blog</link>
    <atom:link href="${SITE}/blog/rss.xml" rel="self" type="application/rss+xml" />
    <description>NYC happy hours, parties and nights out, from prices checked on each bar's and promoter's own page.</description>
    <language>en-us</language>
${guides[0] ? `    <lastBuildDate>${rfc822(guides[0].updated)}</lastBuildDate>\n` : ''}${items}
  </channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
};
