// Builds the list from data/items.json, shows one person's things or everyone's, and shows photos up close.

import { place, study } from './photos.js';

const MAX_TILES = 7; // The most photos an item shows in the list. Opening one shows the rest.

const [list, nav, viewer, track, prev, next, close] = ['list', 'people', 'viewer', 'track', 'prev', 'next', 'close']
  .map((id) => document.getElementById(id));

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function money(amount) {
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

// Proper apostrophes. After a number it means feet, so leave that alone.
const neat = (text) => text.replace(/(?<!\d)'/g, '\u2019');

const label = (item, i) => `${item.name}, photo ${i + 1} of ${item.photos.length}`;

/* The list */

function buildThing(item, owner) {
  const thing = el('article', { className: 'thing', id: item.id, ariaLabel: item.name });

  if (item.photos.length) {
    const tiles = item.photos.slice(0, MAX_TILES).map((file, i) => el('li', {}, buildTile(thing, item, file, i)));
    const photos = el('ul', { className: 'photos' }, ...tiles);
    photos.dataset.count = tiles.length;
    thing.append(photos);
  }

  const what = el('div', { className: 'what' }, el('h2', { textContent: item.name }));
  what.append(el('p', { className: 'whose', textContent: `For ${owner.name}` }));
  if (item.description) what.append(el('p', { className: 'about', textContent: item.description }));

  const get = el('div', { className: 'get' });
  if (item.price !== null) get.append(el('p', { className: 'price', textContent: money(item.price) }));
  const shop = new URL(item.link).hostname.replace(/^www\./, '');
  get.append(el('a', { className: 'buy', href: item.link, target: '_blank', rel: 'noopener noreferrer', textContent: `Buy at ${shop}` }));

  thing.append(el('div', { className: 'text' }, what, get));
  return thing;
}

function buildTile(thing, item, file, i) {
  const tile = el('button', { type: 'button', className: 'photo', ariaLabel: label(item, i) });
  const spare = item.photos.length - MAX_TILES;
  if (i === MAX_TILES - 1 && spare > 0) tile.append(el('span', { className: 'more', textContent: `+${spare}` }));
  tile.addEventListener('click', () => openViewer(thing, item, i, tile));
  hang(tile, file, '', 'lazy').then(({ tint }) => {
    // The tiles take a pale colour from the main photo.
    if (i === 0 && tint) thing.style.setProperty('--tint', `oklch(0.95 ${Math.min(0.022, tint.chroma * 0.18)} ${tint.hue})`);
  });
  return tile;
}

/* Photos */

const studied = new Map();
const hung = new WeakMap();
const resizes = new ResizeObserver((entries) => entries.forEach(({ target }) => fit(target)));

// Puts a photo in a frame. The promise is kept once the photo is there, with what `study` made of it.
function hang(frame, file, alt, loading) {
  return new Promise((done) => {
    const img = el('img', { alt, loading });
    img.addEventListener('load', () => {
      const photo = studied.get(file) ?? study(img);
      studied.set(file, photo);
      if (photo.plain) {
        frame.classList.add('plain');
        img.style.filter = `brightness(${photo.lift})`;
        hung.set(frame, { img, photo });
        fit(frame);
        resizes.observe(frame);
      }
      img.classList.add('ready');
      done(photo);
    });
    img.addEventListener('error', () => {
      frame.classList.add('note');
      frame.replaceChildren('Photo missing');
      done({});
    });
    frame.prepend(img);
    img.src = `data/photos/${file}`;
  });
}

function fit(frame) {
  const { img, photo } = hung.get(frame);
  const { x, y, w, h } = place(photo, frame.clientWidth, frame.clientHeight);
  Object.assign(img.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
}

/* Photos up close */

let openTile = null;
let aim = null; // The photo the last press is heading for, so quick presses add up.

async function openViewer(thing, item, index, tile) {
  openTile = tile;
  const frames = item.photos.map(() => el('div', { className: 'photo' }));
  const ready = frames.map((frame, i) => hang(frame, item.photos[i], label(item, i), 'eager'));
  await ready[index]; // The list has nearly always loaded it already.
  if (viewer.open || openTile !== tile) return;

  morph(tile, () => frames[index], () => {
    viewer.style.setProperty('--tint', thing.style.getPropertyValue('--tint'));
    viewer.ariaLabel = `Photos of ${item.name}`;
    track.replaceChildren(...frames.map((frame) => el('figure', {}, frame)));
    viewer.showModal();
    aim = null;
    track.scrollTo({ left: index * track.clientWidth, behavior: 'instant' });
    track.focus();
    mark();
  });
}

function closeViewer() {
  const tiles = openTile.closest('.photos').querySelectorAll('.photo');
  const index = photoIndex();
  morph(track.children[index].firstChild, () => tiles[Math.min(index, tiles.length - 1)], () => viewer.close());
}

// Grows one picture into another where the browser can, and just switches where it cannot.
function morph(from, to, change) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    change();
    return;
  }
  from.style.viewTransitionName = 'photo';
  const { finished, ready } = document.startViewTransition(() => {
    from.style.viewTransitionName = '';
    change();
    to().style.viewTransitionName = 'photo';
  });
  ready.catch(() => {}); // The browser may skip the animation. The change still happens.
  finished.finally(() => { to().style.viewTransitionName = ''; });
}

const photoIndex = () => Math.round(track.scrollLeft / (track.clientWidth || 1));

function step(by) {
  aim = Math.max(0, Math.min(track.children.length - 1, (aim ?? photoIndex()) + by));
  track.scrollTo({ left: aim * track.clientWidth });
}

// Hides the arrow that has nowhere to go.
function mark() {
  const index = photoIndex();
  for (const [arrow, end] of [[prev, index === 0], [next, index >= track.children.length - 1]]) {
    if (end && arrow === document.activeElement) track.focus();
    arrow.hidden = end;
  }
}

for (const type of ['scrollend', 'pointerdown', 'wheel']) track.addEventListener(type, () => { aim = null; }, { passive: true });
track.addEventListener('scroll', mark, { passive: true });
track.addEventListener('click', (event) => {
  if (event.detail < 2) closeViewer(); // The second half of a double-click would shut a photo that has just opened.
});
prev.addEventListener('click', () => step(-1));
next.addEventListener('click', () => step(1));
close.addEventListener('click', closeViewer);
viewer.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeViewer();
});
addEventListener('keydown', (event) => {
  const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!viewer.open || !by || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  step(by);
});

/* Whose list */

const EVERYONE = { id: 'everyone', name: 'Everyone' };

const say = (message) => list.replaceChildren(el('p', { className: 'message', textContent: message }));

// The address says what to show: a person (#lauren), or one thing (#apple-homeview), which is shown in everyone's list.
function show(people, things) {
  const id = decodeURIComponent(location.hash.slice(1));
  const person = people.find((one) => one.id === id) ?? EVERYONE;
  const shown = things.filter(({ item }) => person === EVERYONE || item.for === person.id);

  if (shown.length) list.replaceChildren(...shown.map(({ thing }) => thing));
  else say('Nothing here yet.');
  for (const whose of list.querySelectorAll('.whose')) whose.hidden = person !== EVERYONE;
  for (const link of nav.children) link.ariaCurrent = link.hash === `#${person.id}` ? 'page' : null;
  nav.querySelector('[aria-current]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  document.title = person === EVERYONE ? 'Wishlist' : `Wishlist: ${person.name}`;

  // The browser looked for the address's thing before the list was here, so look again.
  things.find(({ item }) => item.id === id)?.thing.scrollIntoView();
}

/* Start */

async function load(file) {
  const response = await fetch(`data/${file}`, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  return response.json();
}

try {
  const [people, items] = await Promise.all([load('people.json'), load('items.json')]);
  const things = items.map((item) => ({
    item,
    thing: buildThing(
      { ...item, name: neat(item.name), description: neat(item.description) },
      people.find((one) => one.id === item.for),
    ),
  }));
  nav.append(...[EVERYONE, ...people].map(({ id, name }) => el('a', { href: `#${id}`, textContent: name })));
  addEventListener('hashchange', () => {
    if (viewer.open) viewer.close();
    scrollTo(0, 0);
    show(people, things);
  });
  show(people, things);
} catch (error) {
  console.error(error);
  say('The wishlist could not be loaded. Refresh the page to try again.');
}
