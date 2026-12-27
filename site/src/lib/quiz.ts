/**
 * The magazine's quizzes (Dec 27, 2026): src/data/quizzes/<id>.json, shown by the article that carries `quiz: <id>`.
 * trivia: the first answer is always the right one (the browser shuffles them). sort: each answer belongs to a house.
 * Finished games are counted by quiz_submit and house_submit (score, time, house: nothing about the player).
 */
import trivia from '../data/quizzes/harry-potter.json';
import sort from '../data/quizzes/sorting-hat.json';
import { magArticles, magPath, type MagArticle } from './magazine';

export interface QuizTeaserText { short: string; title: string; text: string; go: string }
export interface QuizLink { href: string; text: string }
export type House = 'g' | 's' | 'r' | 'h';
export interface TriviaQuiz { id: string; kind: 'trivia'; seconds: number; levels: string[]; ranks: [number, string, string][]; teaser: QuizTeaserText; next: QuizLink[]; questions: { q: string; a: string[]; why: string }[] }
export interface SortQuiz { id: string; kind: 'sort'; teaser: QuizTeaserText; next: QuizLink[]; last: { q: string; not: string; you: string }; said: Record<string, string>;
  houses: Record<House, { name: string; emoji: string; who: string; plus: string; minus: string; eve: { t: string; href: string } }>; pairs: Record<string, string>; questions: { q: string; a: [House, string, string][] }[] }

const all: Record<string, TriviaQuiz | SortQuiz> = { 'harry-potter': trivia as unknown as TriviaQuiz, 'sorting-hat': sort as unknown as SortQuiz };
export function quizOf(id: string): TriviaQuiz | SortQuiz {
  const q = all[id]; if (!q) throw new Error(`no quiz ${id} in src/data/quizzes`); return q;
}
/** the public key every visitor's browser already uses for the newsletter form */
export const QUIZ_API = { url: 'https://zqfscuwkxcoktpjhaebv.supabase.co/rest/v1/rpc', key: 'sb_publishable_JxdYGXYsOzPNAC9avS8wfA_SExSJIHc' };
/** the live articles that hold a quiz, with the quiz's own invitation */
export const quizArticles = (): { a: MagArticle; t: QuizTeaserText; href: string }[] => magArticles().filter((a) => a.quiz).map((a) => ({ a, t: quizOf(a.quiz!).teaser, href: magPath(a) }));
