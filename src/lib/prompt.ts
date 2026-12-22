/**
 * The shell prompt shown above each page's title, and in the window's title bar, as if the site were a folder being
 * looked around in a terminal: lists are `ls`, single pages are `cat`. It is decoration, hidden from screen readers.
 */
export const PROMPT_USER = 'will@blog';

/** Pages that are one document rather than a list */
const DOCUMENTS: Record<string, string> = {
  about: 'README.md',
  resume: 'resume.md',
  '404': '404.md',
};

export interface Prompt {
  /** The working folder, from ~ */
  cwd: string;
  command: string;
}

export function promptFor(pathname: string): Prompt {
  const parts = pathname.split('/').filter(Boolean);
  // The journal, newest first
  if (parts.length === 0) return { cwd: '~', command: 'ls -t' };
  // A post is a file in ~/posts
  if (parts[0] === 'posts' && parts[1]) return { cwd: '~/posts', command: `cat ${parts[1]}.md` };
  // The journal's later pages are further down the same list
  const page = parts[0]?.match(/^page(\d+)$/);
  if (page) return { cwd: '~', command: `ls -t | page ${page[1]}` };
  if (parts.length === 1 && DOCUMENTS[parts[0]]) return { cwd: '~', command: `cat ${DOCUMENTS[parts[0]]}` };
  // The archive is laid out as a long listing of every post
  if (parts.length === 1 && parts[0] === 'archives') return { cwd: '~/posts', command: 'ls -la' };
  return { cwd: ['~', ...parts].join('/'), command: 'ls' };
}
