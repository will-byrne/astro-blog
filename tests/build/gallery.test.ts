import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { slugify } from '../../src/lib/slugify';
import { readPosts } from '../helpers/content';
import { exists, page } from './dist';

const GALLERY_DIR = resolve('src/assets/gallery');
const IMAGE = /\.(jpe?g|png|webp|avif)$/i;

// Every folder with images in it should be a gallery with its own page showing all of them
const folders = readdirSync(GALLERY_DIR)
  .filter((name) => statSync(join(GALLERY_DIR, name)).isDirectory())
  .map((name) => ({
    name,
    url: `/gallery/${slugify(name) || name}/`,
    count: readdirSync(join(GALLERY_DIR, name)).filter((file) => IMAGE.test(file)).length,
  }))
  .filter((folder) => folder.count > 0);

describe('the /gallery/ index', () => {
  const doc = page('/gallery/');
  const cards = doc.querySelectorAll('main .card');

  it('has a card for every gallery, linking to its page', () => {
    expect(cards.map((card) => card.querySelector('h2 a')?.getAttribute('href')).sort()).toEqual(folders.map((f) => f.url).sort());
  });

  it.each(folders)('shows how many images $name has', ({ url, count }) => {
    const card = cards.find((c) => c.querySelector('h2 a')?.getAttribute('href') === url)!;
    expect(card.querySelector('.meta .size')?.text).toBe(`${count} ${count === 1 ? 'image' : 'images'}`);
  });

  it('gives every card a cover image', () => {
    for (const card of cards) expect(card.querySelector('img.cover')).toBeTruthy();
  });
});

describe.each(folders)('the $name gallery', ({ url, count }) => {
  it('has its own page', () => {
    expect(exists(url)).toBe(true);
  });

  it(`shows all ${count} images`, () => {
    expect(page(url).querySelectorAll('main .grid img')).toHaveLength(count);
  });

  it('gives every image alt text and makes it zoomable', () => {
    for (const img of page(url).querySelectorAll('main .grid img')) {
      expect(img.getAttribute('alt')?.trim()).toBeTruthy();
      expect(img.hasAttribute('data-zoomable')).toBe(true);
    }
  });

  it('links back to all galleries and on to the others', () => {
    const doc = page(url);
    expect(doc.querySelector('main a[href="/gallery/"]')).toBeTruthy();
    const others = doc.querySelectorAll('nav[aria-label="Other galleries"] a').map((a) => a.getAttribute('href'));
    expect(others.sort()).toEqual(folders.filter((f) => f.url !== url).map((f) => f.url).sort());
  });
});

describe.each(folders)('the $name gallery details', ({ name, url }) => {
  const configPath = join(GALLERY_DIR, name, 'section.json');
  const images: Record<string, { alt?: string; caption?: string }> = existsSync(configPath) ? (JSON.parse(readFileSync(configPath, 'utf8')).images ?? {}) : {};
  const alts = () => page(url).querySelectorAll('main .grid img').map((img) => img.getAttribute('alt'));
  const captions = () => page(url).querySelectorAll('main .grid .caption').map((el) => el.text);

  it('uses the alt text from section.json', () => {
    for (const { alt } of Object.values(images)) if (alt) expect(alts()).toContain(alt);
  });

  it('uses the layout from section.json', () => {
    const layout = existsSync(configPath) ? (JSON.parse(readFileSync(configPath, 'utf8')).layout ?? 'columns') : 'columns';
    expect(page(url).querySelector('main .grid')?.classList.contains(layout)).toBe(true);
  });

  it('shows the captions from section.json', () => {
    const expected = Object.values(images).flatMap(({ caption }) => (caption ? [caption] : []));
    expect(captions().sort()).toEqual(expected.sort());
  });
});

// A post with `gallery:` in its frontmatter links to that gallery, and the gallery links back
const linked = readPosts()
  .filter((post) => !post.data.draft && post.data.gallery)
  .map((post) => ({ file: post.file, post: `/posts/${post.slug}/`, gallery: `/gallery/${slugify(post.data.gallery)}/` }));

describe.each(linked)('$file and its gallery', ({ post, gallery }) => {
  it('links from the post to the gallery', () => {
    expect(page(post).querySelector(`aside.gallery-link a[href="${gallery}"]`)).toBeTruthy();
  });

  it('links from the gallery back to the post', () => {
    expect(page(gallery).querySelector(`main .posts a[href="${post}"]`)).toBeTruthy();
  });
});

it('only lists posts on a gallery that name it', () => {
  for (const { url } of folders) {
    const shown = page(url).querySelectorAll('main .posts a').map((a) => a.getAttribute('href'));
    expect(shown.sort(), url).toEqual(linked.filter((l) => l.gallery === url).map((l) => l.post).sort());
  }
});
