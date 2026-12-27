/**
 * The magazine's quizzes from the visit to the share: how many people opened the page, started, reached questions 5 and 10,
 * finished and shared. Reads the decrypted analytics report (scripts/analytics-session.sh read), prints a table, writes nothing.
 *   node site/scripts/quiz-report.mjs <report.json>
 * People, not presses: one person who plays three times counts once.
 */
import { readFileSync } from 'node:fs';
const q = JSON.parse(readFileSync(process.argv[2], 'utf-8')).ga4?.quiz;
if (!q) { console.log('no quiz data in this report'); process.exit(1); }
const EVENTS = ['quiz_challenge_open', 'quiz_start', 'quiz_q5', 'quiz_q10', 'quiz_finish', 'quiz_share'];
for (const page of ['/magazine/harry-potter-quiz', '/magazine/which-hogwarts-house-am-i-quiz', '/magazine/harry-potter-series-hbo-release-schedule']) {
  const pv = q.pages.find?.((r) => r[0] === page) ?? [page, 0, 0, 0];
  console.log(`${page}: ${pv[2]} people, ${pv[1]} views, ${pv[2] ? Math.round(pv[3] / pv[2]) : 0}s each`);
  const n = Object.fromEntries((q.events.filter?.((r) => r[0] === page) ?? []).map((r) => [r[1], r]));
  if (!page.includes('quiz')) continue;
  const start = n.quiz_start?.[3] ?? 0;
  for (const e of EVENTS) console.log(`  ${e.padEnd(20)} ${String(n[e]?.[3] ?? 0).padStart(6)} people ${String(n[e]?.[2] ?? 0).padStart(6)} times${start && e !== 'quiz_challenge_open' ? `  ${Math.round((100 * (n[e]?.[3] ?? 0)) / start)}% of starters` : ''}`);
}
console.log('last 30 minutes:', JSON.stringify(q.live30min));
