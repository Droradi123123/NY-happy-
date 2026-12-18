import type { APIRoute } from 'astro';
// Dec 18 2026: every crawler may read every page; the AI assistants' search and user agents are named explicitly
// (a named group replaces the * group for that agent, so each one repeats Allow: /).
const AGENTS = ['OAI-SearchBot', 'ChatGPT-User', 'GPTBot', 'PerplexityBot', 'Perplexity-User', 'Claude-SearchBot', 'Claude-User', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'DuckAssistBot', 'MistralAI-User'];
export const GET: APIRoute = () => new Response([
  'User-agent: *', 'Allow: /', '',
  ...AGENTS.flatMap((a) => [`User-agent: ${a}`, 'Allow: /', '']),
  'Sitemap: https://yaynyc.com/sitemap.xml',
  ...['bars', 'parties', 'lists', 'guides', 'other'].map((t) => `Sitemap: https://yaynyc.com/sitemap-${t}.xml`),
  '',
].join('\n'), { headers: { 'Content-Type': 'text/plain' } });
