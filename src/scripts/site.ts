/**
 * Small page behaviours: search, image lightbox, copy and share buttons, back to top
 */

/** A post in /search.json */
interface SearchItem {
  title: string;
  url: string;
  category: string;
  tags: string;
  snippet: string;
  content: string;
}

/** A post's card in /previews.json */
interface Preview {
  title: string;
  date: string;
  readingTime: number;
  series?: string;
  excerpt: string;
  image?: string;
}

// These are always on the page (see BaseLayout.astro)
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// Search
const searchDialog = byId<HTMLDialogElement>('search');
const searchInput = byId<HTMLInputElement>('search-input');
const searchStatus = byId('search-status');
const searchResults = byId('search-results');
const SEARCH_LIMIT = 10;
let searchIndex: SearchItem[] | undefined;

function resultItem(item: SearchItem) {
  const li = document.createElement('li');
  const link = document.createElement('a');
  link.href = item.url;
  const title = document.createElement('strong');
  title.textContent = item.title;
  const detail = document.createElement('span');
  detail.textContent = `${item.category} · ${item.snippet}`;
  link.append(title, detail);
  li.append(link);
  return li;
}

async function runSearch(query: string) {
  const index: SearchItem[] = (searchIndex ??= await fetch('/search.json').then((response) => response.json()));
  // The index may arrive after the input has changed
  if (searchInput.value !== query) return;

  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) {
    searchStatus.textContent = '';
    searchResults.replaceChildren();
    return;
  }

  const matches = index
    .filter((item) => {
      const haystack = `${item.title} ${item.category} ${item.tags} ${item.content}`.toLowerCase();
      return terms.every((term) => haystack.includes(term));
    })
    .slice(0, SEARCH_LIMIT);
  searchStatus.textContent = matches.length === 0 ? 'No posts found.' : '';
  searchResults.replaceChildren(...matches.map(resultItem));
}

const openSearch = () => {
  searchDialog.showModal();
  searchInput.select();
};

searchInput.addEventListener('input', () => runSearch(searchInput.value));
// In a search box, Escape would only clear the text, so it would take two presses to close
searchInput.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  searchDialog.close();
});
document.querySelectorAll('[data-search-open]').forEach((button) => button.addEventListener('click', openSearch));
document.querySelector('[data-search-close]')!.addEventListener('click', () => searchDialog.close());
searchDialog.addEventListener('click', (event) => {
  if (event.target === searchDialog) searchDialog.close();
});

document.addEventListener('keydown', (event) => {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
  // After a dialog closes, Chrome leaves focus on its hidden input until the next frame, so a / pressed
  // straight away comes from there. That is not typing, so it still opens the search.
  const target = event.target as Element;
  const typing = target.closest('input, textarea, select, [contenteditable]') && !target.closest('dialog:not([open])');
  if (typing || document.querySelector('dialog[open]')) return;
  event.preventDefault();
  openSearch();
});

// Image lightbox
const lightbox = byId<HTMLDialogElement>('lightbox');
const lightboxImage = lightbox.querySelector('img')!;
const lightboxDrawing = lightbox.querySelector<HTMLElement>('.lightbox-drawing')!;

// The page only downloads the size it needs, so fetch the largest one when an image is opened
function largestSource(img: HTMLImageElement) {
  const candidates = img.srcset
    .split(',')
    .map((candidate) => candidate.trim().split(/\s+/))
    .filter(([url]) => url);
  if (candidates.length === 0) return img.currentSrc || img.src;
  return candidates.reduce((best, next) => (parseFloat(next[1]) > parseFloat(best[1]) ? next : best))[0];
}

const viewerTitle = lightbox.querySelector<HTMLElement>('.viewer-title')!;
const viewerKeys = lightbox.querySelector<HTMLElement>('.viewer-keys')!;
const position = lightbox.querySelector<HTMLElement>('.viewer-position .visible')!;
const positionSpoken = lightbox.querySelector<HTMLElement>('.viewer-position .sr-only')!;
// The images the open one can step through: the rest of its gallery, or just itself
let group: HTMLImageElement[] = [];
let index = 0;

// Gallery images carry their file name; others take it from their address, e.g. /_astro/andromeda.Ab12.webp
function fileName(img: HTMLImageElement) {
  if (img.dataset.file) return img.dataset.file;
  const last = (img.currentSrc || img.src).split(/[?#]/)[0].split('/').pop() ?? '';
  return decodeURIComponent(last).split('.')[0] || 'image';
}

function showImage(img: HTMLImageElement) {
  lightboxImage.hidden = false;
  lightboxDrawing.hidden = true;
  lightboxImage.src = largestSource(img);
  lightboxImage.alt = img.alt;
  const stepping = group.length > 1;
  viewerTitle.textContent = stepping ? `${fileName(img)} [${index + 1}/${group.length}]` : fileName(img);
  position.textContent = `${index + 1}/${group.length}`;
  positionSpoken.textContent = stepping ? `Image ${index + 1} of ${group.length}` : '';
}

function openLightbox(img: HTMLImageElement) {
  const gallery = img.closest('[data-gallery]');
  group = gallery ? [...gallery.querySelectorAll<HTMLImageElement>('img[data-zoomable]')] : [img];
  index = Math.max(0, group.indexOf(img));
  lightbox.toggleAttribute('data-stepping', group.length > 1);
  viewerKeys.textContent = group.length > 1 ? '←/→ step · esc close' : 'esc close';
  showImage(img);
  lightbox.showModal();
}

function step(by: number) {
  if (group.length < 2) return;
  index = (index + by + group.length) % group.length;
  showImage(group[index]);
}

lightbox.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    step(event.key === 'ArrowLeft' ? -1 : 1);
  }
});

for (const button of lightbox.querySelectorAll<HTMLButtonElement>('[data-step]')) {
  button.addEventListener('click', (event) => {
    // A click anywhere else closes the viewer
    event.stopPropagation();
    step(Number(button.dataset.step));
  });
}

document.querySelectorAll<HTMLImageElement>('.prose img, [data-zoomable]').forEach((img) => {
  // Images inside links or buttons already do something when clicked
  if (img.closest('a, button')) return;
  img.setAttribute('data-zoomable', '');
  img.setAttribute('role', 'button');
  img.setAttribute('tabindex', '0');
  img.setAttribute('aria-label', img.alt ? `Enlarge image: ${img.alt}` : 'Enlarge image');
  img.addEventListener('click', () => openLightbox(img));
  img.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    openLightbox(img);
  });
});

// Drawings made as SVG on the page, like the star maps, open as a copy so they keep the theme's colours
document.querySelectorAll('[data-zoomable-svg]').forEach((button) => {
  button.addEventListener('click', () => {
    lightboxImage.hidden = true;
    lightboxDrawing.replaceChildren(button.querySelector('svg')!.cloneNode(true));
    lightboxDrawing.hidden = false;
    group = [];
    lightbox.removeAttribute('data-stepping');
    viewerTitle.textContent = 'star-map.svg';
    viewerKeys.textContent = 'esc close';
    lightbox.showModal();
  });
});

lightbox.addEventListener('click', () => lightbox.close());
lightbox.addEventListener('close', () => {
  lightboxImage.removeAttribute('src');
  lightboxDrawing.replaceChildren();
});

// Copy buttons on code blocks
document.addEventListener('click', async (event) => {
  const button = (event.target as Element).closest('.copy-button');
  if (!button) return;
  const code = button.closest('.code-block')?.querySelector('pre')?.textContent ?? '';
  try {
    await navigator.clipboard.writeText(code);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Failed';
  }
  setTimeout(() => {
    button.textContent = 'Copy';
  }, 2000);
});

// Share a post: the device's share sheet where there is one, otherwise copy the link
const shareButton = document.getElementById('share');
shareButton?.addEventListener('click', async () => {
  const label = shareButton.querySelector('span')!;
  const url = window.location.href.split('#')[0];
  try {
    if (navigator.share) {
      await navigator.share({ title: document.title, url });
    } else {
      await navigator.clipboard.writeText(url);
      label.textContent = 'Link copied';
      setTimeout(() => {
        label.textContent = 'Share';
      }, 2000);
    }
  } catch {
    // Cancelling the share sheet is not an error worth showing
  }
});

// Back to top
const backToTop = byId<HTMLButtonElement>('back-to-top');
const updateBackToTop = () => {
  backToTop.hidden = window.scrollY < 800;
};
window.addEventListener('scroll', updateBackToTop, { passive: true });
updateBackToTop();
backToTop.addEventListener('click', () => window.scrollTo({ top: 0 }));

// Previews of other posts: hovering, or tabbing to, a link to another post in the text shows a card with its title,
// date, reading time and summary. The card only repeats what is behind the link, so screen readers skip it.
const POST_PATH = /^\/posts\/[^/]+\/?$/;
const previewLinks = [...document.querySelectorAll<HTMLAnchorElement>('.prose a[href]')].filter((link) => {
  const url = new URL(link.href, window.location.href);
  return url.origin === window.location.origin && POST_PATH.test(url.pathname) && url.pathname.replace(/\/?$/, '/') !== window.location.pathname;
});

if (previewLinks.length) {
  let previews: Record<string, Preview> | undefined;
  let showTimer: ReturnType<typeof setTimeout> | undefined;
  let current: HTMLAnchorElement | undefined;
  const card = document.createElement('div');
  card.className = 'post-preview';
  card.setAttribute('aria-hidden', 'true');
  card.hidden = true;
  document.body.append(card);

  const pathOf = (link: HTMLAnchorElement) => new URL(link.href, window.location.href).pathname.replace(/\/?$/, '/');

  function fill(preview: Preview) {
    card.replaceChildren();
    if (preview.image) {
      const img = document.createElement('img');
      img.src = preview.image;
      img.alt = '';
      card.append(img);
    }
    const meta = document.createElement('p');
    meta.className = 'meta';
    meta.textContent = [preview.date, `${preview.readingTime} min read`, preview.series && `Part of ${preview.series}`].filter(Boolean).join(' · ');
    const title = document.createElement('p');
    title.className = 'preview-title';
    title.textContent = preview.title;
    const excerpt = document.createElement('p');
    excerpt.className = 'preview-excerpt';
    excerpt.textContent = preview.excerpt;
    card.append(meta, title, excerpt);
  }

  // Below the link, or above it if there is no room below; kept inside the screen sideways
  function position(link: HTMLAnchorElement) {
    const rect = link.getClientRects()[0] ?? link.getBoundingClientRect();
    const width = card.offsetWidth;
    const height = card.offsetHeight;
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    const below = rect.bottom + 8;
    const top = below + height > window.innerHeight - 8 && rect.top - height - 8 > 8 ? rect.top - height - 8 : below;
    card.style.left = `${left + window.scrollX}px`;
    card.style.top = `${top + window.scrollY}px`;
  }

  async function show(link: HTMLAnchorElement) {
    current = link;
    try {
      previews ??= (await fetch('/previews.json').then((response) => response.json())) as Record<string, Preview>;
    } catch {
      return;
    }
    const preview = previews[pathOf(link)];
    // The pointer may have moved on while the previews loaded
    if (!preview || current !== link) return;
    fill(preview);
    card.hidden = false;
    position(link);
  }

  function hide() {
    clearTimeout(showTimer);
    current = undefined;
    card.hidden = true;
  }

  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)');
  for (const link of previewLinks) {
    link.addEventListener('mouseenter', () => {
      if (!canHover.matches) return;
      clearTimeout(showTimer);
      showTimer = setTimeout(() => show(link), 300);
    });
    link.addEventListener('mouseleave', hide);
    link.addEventListener('focus', () => {
      if (link.matches(':focus-visible')) show(link);
    });
    link.addEventListener('blur', hide);
  }
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !card.hidden) hide();
  });
  window.addEventListener('resize', hide);
}
