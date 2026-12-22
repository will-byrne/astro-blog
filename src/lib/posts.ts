import { getCollection, type CollectionEntry } from 'astro:content';
import { slugify } from './slugify';

export type Post = CollectionEntry<'posts'>;

export const SITE_TITLE = "Will's Tech Blog";
export const SITE_DESCRIPTION = 'A journal of tech, music and life.';
export const POSTS_PER_PAGE = 10;

// Drafts are visible in `astro dev` but never built for production
export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection('posts', ({ data }) => import.meta.env.DEV || !data.draft);
  return posts.sort((a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime());
}

export const postUrl = (post: Post) => `/posts/${post.id}/`;

export { slugify };

export interface Term {
  slug: string;
  label: string;
  posts: Post[];
}

// Groups by slug so that labels differing only in case share one page
function groupPosts(posts: Post[], labelsOf: (post: Post) => string[]): Term[] {
  const terms = new Map<string, Term>();
  for (const post of posts) {
    for (const label of labelsOf(post)) {
      const slug = slugify(label);
      const term = terms.get(slug) ?? { slug, label, posts: [] };
      term.posts.push(post);
      terms.set(slug, term);
    }
  }
  return [...terms.values()].sort((a, b) => a.label.localeCompare(b.label));
}

export const getTags = (posts: Post[]) => groupPosts(posts, (post) => post.data.tags);
export const getCategories = (posts: Post[]) => groupPosts(posts, (post) => [post.data.category]);

export function groupByYear(posts: Post[]): [number, Post[]][] {
  const years = new Map<number, Post[]>();
  for (const post of posts) {
    const year = post.data.pubDate.getUTCFullYear();
    years.set(year, [...(years.get(year) ?? []), post]);
  }
  return [...years];
}

export interface Series {
  name: string;
  /** Every part, oldest first */
  posts: Post[];
  /** Where this post comes in `posts`, from 0 */
  index: number;
}

const seriesSlug = (post: Post) => (post.data.series ? slugify(post.data.series) : undefined);

/** The series a post is part of, matched by name ignoring case, or undefined if it is not in one */
export function getSeries(post: Post, posts: Post[]): Series | undefined {
  const slug = seriesSlug(post);
  if (!slug) return undefined;
  const parts = posts
    .filter((other) => seriesSlug(other) === slug)
    .sort((a, b) => a.data.pubDate.getTime() - b.data.pubDate.getTime());
  // The post itself may be missing from `posts`, e.g. a draft in a production build
  if (!parts.some((other) => other.id === post.id)) return undefined;
  return { name: post.data.series!, posts: parts, index: parts.findIndex((other) => other.id === post.id) };
}

// Posts sharing the most tags and category, newest first on a tie.
// Other parts of the same series are left out, as the series box already lists them.
export function getRelatedPosts(post: Post, posts: Post[], limit = 3): Post[] {
  const series = seriesSlug(post);
  const score = (other: Post) =>
    other.data.tags.filter((tag) => post.data.tags.includes(tag)).length +
    (other.data.category === post.data.category ? 0.5 : 0);
  return posts
    .filter((other) => other.id !== post.id && score(other) > 0 && (!series || seriesSlug(other) !== series))
    .sort((a, b) => score(b) - score(a))
    .slice(0, limit);
}

// Markdown links to a post, e.g. [text](/posts/ipad_ai/) or [text](/posts/ipad_ai/#heading), with or without the
// trailing slash or the site's own domain. Images are left out, as ![alt](...) is not a link to read.
const POST_LINK = /(?<!!)\[[^\]]*\]\(\s*(?:https?:\/\/[^/\s)]+)?\/posts\/([^/#?\s)]+)\/?(?:[#?][^\s)]*)?\s*(?:"[^"]*")?\)/g;

/** The ids of the posts a post's text links to */
export function linkedPostIds(post: Post): Set<string> {
  return new Set([...(post.body ?? '').matchAll(POST_LINK)].map((match) => decodeURIComponent(match[1])));
}

/** Posts whose text links to this one, newest first */
export function getBacklinks(post: Post, posts: Post[]): Post[] {
  return posts.filter((other) => other.id !== post.id && linkedPostIds(other).has(post.id));
}

export function plainText(markdown: string): string {
  return markdown
    .replace(/^```.*$/gm, ' ')
    .replace(/<!--[\s\S]*?-->|<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getExcerpt(post: Post, maxLength = 200): string {
  if (post.data.description) return post.data.description;
  const prose = (post.body ?? '').replace(/```[\s\S]*?```/g, ' ').replace(/^#+\s.*$/gm, ' ').replace(/^\s*[-*+]\s+/gm, '');
  const text = plainText(prose);
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).replace(/\s+\S*$/, '')}…`;
}

export function getWordCount(post: Post): number {
  return plainText(post.body ?? '').split(/\s+/).filter(Boolean).length;
}

/** A word count the way ls -lh shows a size: 783, 2.2k, 17k */
export function formatWordCount(words: number): string {
  if (words < 1000) return String(words);
  if (words < 9950) return `${(words / 1000).toFixed(1)}k`;
  return `${Math.round(words / 1000)}k`;
}

// 200 words per minute
export function getReadingTime(post: Post): number {
  return Math.ceil(getWordCount(post) / 200) || 1;
}

// Dates are stored in UTC, so format them that way or they shift with the build machine's timezone
export function formatDate(date: Date): string {
  return date.toLocaleDateString('en-GB', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}
