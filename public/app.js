import { place, study, toCss, toLinear } from './photos.js';
import { writeSign } from './signs.js';
import { createStreet, DEPTH } from './street.js';

const MAX_PANES = 7;

// Tiles, door and display colours for each shop, as OKLCH: lightness, strength and hue.
const PAINTS = [
  { tile: [0.42, 0.09, 163], door: [0.62, 0.18, 37], room: [0.94, 0.045, 68] },
  { tile: [0.38, 0.125, 20], door: [0.8, 0.14, 84], room: [0.93, 0.045, 45] },
  { tile: [0.43, 0.085, 225], door: [0.84, 0.15, 95], room: [0.92, 0.055, 38] },
  { tile: [0.38, 0.1, 335], door: [0.73, 0.16, 55], room: [0.94, 0.04, 62] },
  { tile: [0.4, 0.13, 264], door: [0.77, 0.13, 355], room: [0.94, 0.04, 70] },
];

const loading = fetch('data/items.json', { cache: 'no-cache' }); // First, because the next part takes a moment.
loading.catch(() => {}); // Dealt with below.

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const row = $('row');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const walkable = matchMedia('(min-width: 900px) and (min-height: 600px)');
const sideways = matchMedia('(min-width: 640px) and (max-height: 599px)');
const street = createStreet(refreshAll);
let shops = [];

/* Helpers */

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

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const mix = (a, b, share) => a + (b - a) * share;

/* Building the shops */

function buildShop(item, index, all) {
  // Counted from the end, so shops keep their colours when new ones open at the start.
  const paint = PAINTS[(all.length - 1 - index) % PAINTS.length];
  const shop = { item, index, paint, tile: toLinear(paint.tile), lamp: [0.96, 0.02, 80], awake: false, litAt: null };

  const panes = item.photos.slice(0, MAX_PANES).map((file, i) => buildPane(shop, file, i));
  shop.panes = panes.length ? panes : [buildEmptyPane()];
  const list = el('ul', { className: 'panes' }, ...shop.panes.map((pane) => el('li', {}, pane.el)));

  shop.sign = el('h2', { className: 'sign' });
  shop.price = item.price === null ? null : el('p', { className: 'price' });
  const about = () => el('p', { className: 'about', textContent: item.description });
  const glass = el('div', { className: 'glass' }, about(), shop.price ?? el('p', { className: 'unpriced', textContent: 'No price yet' }));
  const seller = el('span', { className: 'seller' });
  new URL(item.link).hostname.replace(/^www\./, '').split('.').forEach((part, i) => {
    seller.append(...(i ? [el('wbr'), `.${part}`] : [part]));
  });
  const buy = el('a', { className: 'buy', href: item.link, target: '_blank', rel: 'noopener noreferrer' }, 'Buy at ', seller);
  const door = el('div', { className: 'door' }, el('div', { className: 'leaf' }, glass, buy));
  shop.door = { el: door, glass, buy, litAt: null, on: 0, open: 0, opening: false };
  for (const event of ['pointerenter', 'pointerleave', 'focus', 'blur']) {
    buy.addEventListener(event, () => {
      shop.door.opening = event === 'pointerenter' || buy.matches(':focus-visible');
      refresh();
    });
  }

  shop.scene = el('canvas', { className: 'scene', ariaHidden: 'true' });
  shop.pavement = el('div', { className: 'pavement' }, about());
  shop.front = el('div', { className: 'front' }, list, door);
  shop.front.dataset.count = shop.panes.length;
  shop.el = el('article', { className: 'shop' }, shop.scene, shop.sign, shop.front, shop.pavement);
  const colours = {
    '--tile': [paint.tile[0] - 0.12, paint.tile[1], paint.tile[2]],
    '--door': paint.door,
    '--room': paint.room,
    '--room-shade': [paint.room[0] - 0.11, paint.room[1] * 1.5, paint.room[2] - 8],
    '--frame': [0.19, paint.tile[1] * 0.3, paint.tile[2]],
    '--lamp': shop.lamp,
  };
  for (const [name, colour] of Object.entries(colours)) shop.el.style.setProperty(name, toCss(colour));
  return shop;
}

const EMPTY = { plain: true, small: null }; // Stands in for a photo when there is none.

const displayBox = () => el('span', { className: 'room' }, el('i', { className: 'back' }), el('i', { className: 'lid' }), el('i', { className: 'floor' }));

function buildPane(shop, file, i) {
  const { item } = shop;
  const img = el('img', { alt: '', decoding: 'async' });
  const shadow = el('span', { className: 'shadow', hidden: true });
  const body = el('span', { className: 'body' });
  const button = el('button', {
    type: 'button',
    className: 'pane',
    ariaLabel: `${item.name}, photo ${i + 1} of ${item.photos.length}`,
  }, displayBox(), shadow, body, img);
  const spare = item.photos.length - MAX_PANES;
  if (i === MAX_PANES - 1 && spare > 0) button.append(el('span', { className: 'more', textContent: `+${spare}` }));
  const pane = { el: button, img, shadow, body, src: `data/photos/${file}`, photo: null, litAt: null, on: 0, warm: 0, look: 0 };
  button.addEventListener('click', () => openViewer(shop, i, button));
  for (const [event, near] of [['pointerenter', true], ['pointerleave', false]]) {
    button.addEventListener(event, () => {
      pane.near = near;
      refresh();
    });
  }
  return pane;
}

function buildEmptyPane() {
  const node = el('div', { className: 'pane plain' }, displayBox(), el('span', { className: 'note', textContent: 'No photo yet' }));
  return { el: node, photo: EMPTY, litAt: null, on: 0, warm: 0, look: 0 };
}

// Loads a shop's photos. Only shops close by are woken.
function wake(shop) {
  if (shop.awake) return;
  shop.awake = true;
  shop.panes.forEach(async (pane, i) => {
    if (!pane.img) return;
    pane.img.src = pane.src;
    try {
      await pane.img.decode();
      pane.photo = study(pane.img);
    } catch {
      pane.photo = EMPTY;
      pane.img.remove();
      pane.img = null;
      pane.el.append(el('span', { className: 'note', textContent: 'Photo missing' }));
    }
    pane.el.classList.toggle('plain', pane.photo.plain);
    if (i === 0 && pane.photo.tint) {
      // The sign takes a little of its colour from the cover photo.
      const { hue, chroma } = pane.photo.tint;
      shop.lamp = [0.96, Math.min(0.045, chroma * 0.4), hue];
      shop.el.style.setProperty('--lamp', toCss(shop.lamp));
    }
    fill(pane);
    if (shop.litAt !== null) pane.litAt = Math.max(performance.now(), pane.litAt);
    shop.stale = true;
    refresh();
  });
}

// Puts a photo in its window.
function fill(pane) {
  if (!pane.img || !pane.photo || !pane.box) return;
  const { photo, img, shadow, body } = pane;
  const spot = place(photo, pane.box.w, pane.box.h);
  pane.spot = spot;
  for (const part of [img, body]) Object.assign(part.style, { left: `${spot.x}px`, top: `${spot.y}px`, width: `${spot.w}px`, height: `${spot.h}px` });
  body.style.maskImage = photo.body ?? '';
  img.style.filter = photo.plain ? `brightness(${photo.lift.toFixed(3)})` : '';
  shadow.hidden = !spot.stands;
  if (spot.stands) {
    const across = (photo.box.right - photo.box.left) * spot.w;
    Object.assign(shadow.style, {
      left: `${spot.x + photo.box.left * spot.w - across * 0.04}px`,
      top: `${spot.y + photo.box.bottom * spot.h}px`,
      width: `${across * 1.08}px`,
      height: `${Math.max(8, across * 0.08)}px`,
    });
  }
}

/* Measuring. Boxes are kept relative to each shop's top left corner. */

// Sets the description on the door as large as it can be.
function fitText(glass) {
  const text = glass.querySelector('.about');
  text.style.fontSize = '';
  let size = parseFloat(getComputedStyle(text).fontSize);
  while (text.scrollHeight > text.clientHeight && size > 13) {
    size = Math.max(13, size - 1);
    text.style.fontSize = `${size}px`;
  }
}

const view = { walking: false, width: 0, height: 0, step: 0, stride: 1 };

function layout() {
  const here = nearest();
  const root = document.documentElement;
  view.walking = walkable.matches;
  root.classList.toggle('walk', view.walking);
  root.classList.toggle('beside', view.walking || sideways.matches);
  root.classList.toggle('many', shops.length > 1);
  view.width = stage.clientWidth;
  view.height = view.walking ? stage.clientHeight : innerHeight;
  if (!view.walking) {
    street?.canvas.remove();
    camera = sway = swayTo = 0;
  }

  for (const shop of shops) {
    writeSign(shop.sign, shop.item.name, [[1, 1], [2, 0.68], [3, 0.5], [4, 0.4]]);
    if (shop.price) writeSign(shop.price, money(shop.item.price));
    if (view.walking) fitText(shop.door.glass);
  }
  const corner = row.getBoundingClientRect();
  for (const shop of shops) {
    const outer = shop.el.getBoundingClientRect();
    const inside = (node) => {
      const box = node.getBoundingClientRect();
      return { x: box.left - outer.left, y: box.top - outer.top, w: box.width, h: box.height };
    };
    Object.assign(shop, { x: outer.left - corner.left, w: outer.width, h: outer.height });
    for (const pane of shop.panes) {
      pane.box = inside(pane.el);
      fill(pane);
    }
    shop.door.box = inside(shop.door.el);
    shop.door.pane = inside(shop.door.glass);
    shop.door.plate = inside(shop.door.buy);
    shop.ground = inside(shop.pavement).y;
    shop.frontBox = inside(shop.front);
    shop.letters = [...shop.sign.children].map(inside);
  }
  view.step = shops.length > 1 ? shops[1].x - shops[0].x : 0;
  view.stride = Math.round(view.height * 0.8);
  $('street').style.setProperty('--length', `${view.stride * (shops.length - 1)}px`);
  if (here > 0) goTo(here, 'instant');
  refreshAll();
}

/* Lights. They come on when you get to a shop: sign first, then the windows, then the door. */

const DARK = 0.1;

function lightUp(shop, now) {
  if (shop.litAt !== null) return;
  shop.litAt = now;
  shop.panes.forEach((pane, i) => { pane.litAt = now + 250 + i * 120; });
  shop.door.litAt = now + 350 + shop.panes.length * 120;
}

// A light warms up with a single dip, like an old tube.
function glowAt(litAt, now) {
  if (litAt === null) return DARK;
  if (calm.matches) return 1;
  const t = now - litAt;
  if (t <= 0) return DARK;
  if (t < 90) return mix(DARK, 0.8, t / 90);
  if (t < 180) return mix(0.8, 0.45, (t - 90) / 90);
  return mix(1, 0.45, Math.max(0, 1 - (t - 180) / 600) ** 3);
}

/* Painting */

let stale = true; // Something has changed, so paint on the next frame.
let paintedAt = 0;
let camera = 0;
let sway = 0;
let swayTo = 0;
let drops = [];
let nextDrip = 0;

function refresh() {
  stale = true;
}

function refreshAll() {
  for (const shop of shops) shop.stale = true;
  refresh();
}

const moving = () => !calm.matches && !street?.slow;

// Changes a CSS variable, but only if anyone could see the difference: every change means a redraw.
function vary(node, name, value, least = 0.004) {
  node.shown ??= {};
  if (Math.abs(node.shown[name] - value) < least) return false;
  node.shown[name] = value;
  node.style.setProperty(name, value.toFixed(3));
  return true;
}

// Sets a shop's lights and glass. Returns true if its lights have changed since last time.
function update(shop, now, left) {
  const ease = (from, to) => (calm.matches || Math.abs(to - from) < 0.004 ? to : mix(from, to, 0.14));
  const { door } = shop;
  // While its lights warm up, a shop's windows get layers of their own, which are cheap to dim.
  const warming = shop.litAt !== null && now < door.litAt + 900;
  if (warming !== shop.warming) shop.el.classList.toggle('warming', (shop.warming = warming));
  shop.on = glowAt(shop.litAt, now);
  door.on = glowAt(door.litAt, now);
  door.open = ease(door.open, door.opening ? 1 : 0);
  let changed = vary(shop.sign, '--on', shop.on);
  changed = vary(door.el, '--on', door.on) || changed;
  changed = vary(door.el, '--open', door.open) || changed;

  for (const pane of shop.panes) {
    const warm = ease(pane.warm, pane.near ? 1 : 0);
    changed ||= warm !== pane.warm;
    pane.warm = warm;
    pane.on = pane.photo ? glowAt(pane.litAt, now) : DARK;
    changed = vary(pane.el, '--on', pane.on) || changed;
    // What is behind the glass slides against the frame as we move past.
    const aside = clamp((left + pane.box.x + pane.box.w / 2 - view.width / 2) / (view.width * 0.6), -1, 1);
    pane.look = view.walking ? -aside * Math.min(18, pane.box.w * 0.036) : 0;
    vary(pane.el, '--look', pane.look, 0.8);
  }
  return changed;
}

// Draws a shop's lights for the street to reflect.
function drawLights(pen, shop, left) {
  const { room, door: paint } = shop.paint;
  for (const pane of shop.panes) {
    if (!pane.photo) continue;
    const { x, y, w, h } = pane.box;
    pen.save();
    pen.beginPath();
    pen.rect(left + x, y, w, h);
    pen.clip();
    pen.globalAlpha = pane.on;
    if (pane.photo.plain) {
      const fade = pen.createLinearGradient(0, y, 0, y + h);
      fade.addColorStop(0, '#fff');
      fade.addColorStop(0.35, toCss(room));
      fade.addColorStop(0.82, toCss([room[0] - 0.12, room[1] * 1.6, room[2]]));
      fade.addColorStop(0.83, toCss([room[0] - 0.04, room[1] * 1.2, room[2]]));
      fade.addColorStop(1, toCss([room[0] - 0.03, room[1] * 1.3, room[2]]));
      pen.fillStyle = fade;
      pen.fillRect(left + x, y, w, h);
      pen.globalCompositeOperation = 'multiply';
    }
    if (pane.photo.small) {
      pen.drawImage(pane.photo.small, left + x + pane.spot.x + pane.look, y + pane.spot.y, pane.spot.w, pane.spot.h);
    } else if (!pane.photo.plain) {
      pen.fillStyle = toCss([0.6, 0.05, 70]);
      pen.fillRect(left + x, y, w, h);
    }
    pen.globalCompositeOperation = 'lighter';
    pen.globalAlpha = pane.on * pane.warm * 0.2;
    pen.fillStyle = toCss(room);
    pen.fillRect(left + x, y, w, h);
    pen.restore();
  }

  const { box, pane, plate, on, open } = shop.door;
  pen.globalAlpha = on * 0.6;
  pen.fillStyle = toCss(paint);
  pen.fillRect(left + box.x, box.y, box.w, box.h);
  pen.globalAlpha = on;
  pen.fillStyle = toCss(room);
  pen.fillRect(left + pane.x, pane.y, pane.w, pane.h);
  pen.fillStyle = '#17120e';
  pen.fillRect(left + plate.x, plate.y, plate.w, plate.h);
  pen.globalAlpha = open;
  pen.fillStyle = '#fff';
  pen.fillRect(left + box.x, box.y, box.w * 0.2, box.h);

  pen.globalAlpha = shop.on * 0.4;
  pen.fillStyle = toCss(shop.lamp);
  for (const line of shop.letters) pen.fillRect(left + line.x, line.y + line.h * 0.3, line.w, line.h * 0.42);
  pen.globalAlpha = 1;
}

function frame(now) {
  requestAnimationFrame(frame);
  if (view.walking) {
    const to = (scrollY / view.stride) * view.step;
    if (to !== camera) stale = true;
    camera = to;
    if (Math.abs(swayTo - sway) > 0.05) stale = true;
    sway = mix(sway, swayTo, 0.06);
  }
  if (moving()) {
    // The odd drip keeps the puddles moving.
    if (now > nextDrip) {
      nextDrip = now + 700 + Math.random() * 1600;
      splash(Math.random() * view.width, 0.1 + Math.random() * 0.8, now);
    }
    drops = drops.filter((drop) => now - drop.born < 2600);
    if (!stale && now - paintedAt < 30) return;
  } else {
    drops = [];
    if (!stale) return;
  }
  stale = false;
  paintedAt = now;
  if (view.walking) paintWalk(now);
  else paintStack(now);
}

const eyeLevel = (ground) => ground - Math.min(330, ground * 0.48);

function splash(x, down, now = performance.now()) {
  const ground = view.walking ? shops[0].ground : 0;
  const eye = ground - 330;
  const y = ground + (view.walking ? view.height - ground : 240) * down;
  const far = (ground - eye) / (y - eye);
  drops = [...drops, { x: (x - view.width / 2) * far + view.width / 2 + camera + sway, z: (1 - far) * DEPTH, born: now }].slice(-10);
}

const aged = (now) => drops.map(({ x, z, born }) => ({ x, z, age: (now - born) / 1000 }));

function paintWalk(now) {
  const at = camera + sway;
  row.style.transform = `translate3d(${-at}px, 0, 0)`;
  const inSight = [];
  for (const shop of shops) {
    const left = shop.x - at;
    const off = Math.abs(left + shop.w / 2 - view.width / 2);
    if (off < view.step * 2.2 || !view.step) wake(shop);
    if (off > shop.w / 2 + view.width / 2 + 260) continue;
    if (off < view.width * 0.6) lightUp(shop, now);
    if (update(shop, now, left)) refresh();
    inSight.push(shop);
  }
  if (!street) return;
  if (street.canvas.parentNode !== stage) stage.prepend(street.canvas);
  const { ground } = shops[0];
  street.paint({
    width: view.width,
    height: view.height,
    ground,
    eye: eyeLevel(ground),
    camera: at,
    time: moving() ? now / 1000 : 0,
    shops: inSight.map((shop) => ({ start: shop.index ? shop.x - (view.step - shop.w) / 2 : -1e6, tile: shop.tile, front: { ...shop.frontBox, x: shop.frontBox.x + shop.x - at } })),
    drops: aged(now),
    draw: (pen) => inSight.forEach((shop) => drawLights(pen, shop, shop.x - at)),
  });
}

function paintStack(now) {
  row.style.transform = '';
  const middle = nearest();
  for (const shop of shops) {
    const { top, bottom } = shop.el.getBoundingClientRect();
    if (bottom < -innerHeight || top > innerHeight * 2) {
      if (!shop.stale) Object.assign(shop.scene, { width: 0, height: 0 }); // Gives back the memory.
      shop.stale = true;
      continue;
    }
    wake(shop);
    if (bottom > 0 && top < innerHeight * 0.65) lightUp(shop, now);
    const changed = update(shop, now, 0);
    if (changed) refresh();
    // Water only moves in front of the shop you are looking at. The rest are painted when they change.
    if (!street || !(changed || shop.stale || (moving() && shop.index === middle))) continue;
    shop.stale = false;
    street.paint({
      width: shop.w,
      height: shop.h,
      ground: shop.ground,
      eye: shop.ground - 330,
      camera: 0,
      time: moving() ? now / 1000 : 0,
      shops: [{ start: -1e6, tile: shop.tile, front: shop.frontBox }],
      drops: aged(now),
      draw: (pen) => drawLights(pen, shop, 0),
    });
    const { width, height } = street.canvas;
    if (shop.scene.width !== width || shop.scene.height !== height) Object.assign(shop.scene, { width, height });
    shop.scene.getContext('2d').drawImage(street.canvas, 0, 0);
  }
}

/* Getting around */

function nearest() {
  if (!shops.length) return 0;
  if (view.walking) return clamp(Math.round(scrollY / view.stride), 0, shops.length - 1);
  const middles = shops.map((shop) => {
    const { top, bottom } = shop.el.getBoundingClientRect();
    return Math.abs((top + bottom) / 2 - innerHeight / 2);
  });
  return middles.indexOf(Math.min(...middles));
}

function goTo(index, behavior) {
  const shop = shops[clamp(index, 0, shops.length - 1)];
  // Walk to a shop nearby, but do not run past the whole street to get to one far away.
  behavior ??= calm.matches || Math.abs(shop.index - nearest()) > 2 ? 'instant' : 'smooth';
  if (view.walking) scrollTo({ top: shop.index * view.stride, behavior });
  else shop.el.scrollIntoView({ behavior });
}

function goToAddress(behavior) {
  const shop = shops.find(({ item }) => item.id === decodeURIComponent(location.hash.slice(1)));
  if (shop) goTo(shop.index, behavior);
}

const steps = { back: $('back'), onward: $('onward') };
let shownIndex = -1;

// Names the shops on either side.
function arrive() {
  const index = nearest();
  if (index === shownIndex || shops.length < 2) return;
  shownIndex = index;
  const before = shops[index - 1];
  const after = shops[index + 1];
  steps.back.hidden = !before;
  steps.onward.hidden = !after;
  steps.back.replaceChildren(...(before ? ['\u2190', el('span', { textContent: before.item.name })] : []));
  steps.onward.replaceChildren(...(after ? [el('span', { textContent: after.item.name }), '\u2192'] : []));
}
steps.back.addEventListener('click', () => goTo(nearest() - 1));
steps.onward.addEventListener('click', () => goTo(nearest() + 1));

// If you stop between two shops, walk on to the nearest one.
let stoodAt = 0;
let settling;
let touching = false;

function settle() {
  if (touching || shops.length < 2) return;
  if (view.walking && !calm.matches) {
    const at = scrollY / view.stride;
    let to = Math.round(at);
    // One notch of the mouse wheel is enough to set off for the next shop.
    if (to === stoodAt && Math.abs(at - stoodAt) > 0.03) to += Math.sign(at - stoodAt);
    if (Math.abs(to - at) * view.stride > 1) {
      stoodAt = to;
      goTo(to, 'smooth');
      return;
    }
  }
  stoodAt = nearest();
  try {
    history.replaceState(null, '', stoodAt ? `#${shops[stoodAt].item.id}` : location.pathname + location.search);
  } catch {
    // Not allowed inside some frames, and nothing depends on it.
  }
}

function settleSoon() {
  clearTimeout(settling);
  settling = setTimeout(settle, 140);
}

addEventListener('scroll', () => {
  if (view.walking || !moving()) refresh();
  arrive();
  settleSoon();
}, { passive: true });

addEventListener('hashchange', () => goToAddress());

// Sideways swipes on a trackpad walk along the street too.
addEventListener('wheel', (event) => {
  if (!view.walking || document.querySelector('dialog[open]') || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
  event.preventDefault();
  scrollBy({ top: event.deltaX, behavior: 'instant' });
}, { passive: false });

// Which way an arrow key points. With a modifier it belongs to the browser: Alt and left goes back a page.
function arrow(event) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return 0;
  return { ArrowLeft: -1, ArrowRight: 1 }[event.key] ?? 0;
}

addEventListener('keydown', (event) => {
  const step = arrow(event);
  if (!step || !view.walking || document.querySelector('dialog[open]')) return;
  event.preventDefault();
  goTo(nearest() + step);
});

// Clicking on the shop next door walks you there. Only then do its door and windows work.
row.addEventListener('click', (event) => {
  const shop = shops.find(({ el: node }) => node.contains(event.target));
  if (!view.walking || !shop || !event.detail || Math.abs(shop.index - scrollY / view.stride) < 0.3) return;
  event.preventDefault();
  event.stopPropagation();
  goTo(shop.index);
}, { capture: true });

// Tabbing into the next shop walks you there.
row.addEventListener('focusin', (event) => {
  if (!view.walking || !event.target.matches(':focus-visible')) return; // Clicks are handled below.
  const shop = shops.find(({ el: node }) => node.contains(event.target));
  if (shop && shop.index !== nearest()) goTo(shop.index);
});

// On a touch screen, drag the street sideways.
let drag = null;
stage.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse' || !view.walking || shops.length < 2) return;
  touching = true;
  drag = { x: event.clientX, from: scrollY };
});
stage.addEventListener('pointermove', (event) => {
  if (drag) scrollTo({ top: drag.from - (event.clientX - drag.x) * (view.stride / view.step), behavior: 'instant' });
});
stage.addEventListener('pointercancel', () => { drag = null; }); // It has turned into an ordinary scroll.
for (const event of ['pointerup', 'touchend', 'touchcancel']) {
  addEventListener(event, () => {
    if (!touching) return;
    drag = null;
    touching = false;
    settleSoon();
  }, { passive: true });
}

// Step in a puddle.
let lastSplash = null;
function step(event) {
  if (!moving() || !shops.length || document.querySelector('dialog[open]')) return;
  let top = shops[0].ground;
  let depth = view.height - top;
  if (!view.walking) {
    const pavement = event.target.closest?.('.pavement')?.getBoundingClientRect();
    if (!pavement) return;
    top = pavement.top;
    depth = 240;
  }
  if (event.clientY < top) return;
  if (lastSplash && Math.hypot(lastSplash.x - event.clientX, lastSplash.y - event.clientY) < 70) return;
  lastSplash = { x: event.clientX, y: event.clientY };
  splash(event.clientX, (event.clientY - top) / depth);
}
addEventListener('pointerdown', (event) => {
  lastSplash = null;
  step(event);
}, { passive: true });
addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse') return;
  if (view.walking && moving()) swayTo = (event.clientX / view.width - 0.5) * 40;
  step(event);
}, { passive: true });

/* Dialogs */

const directory = $('directory');
const viewer = $('viewer');
const track = $('track');
let viewing = null; // The shop whose photos are open.
let big = []; // Those photos.

for (const dialog of document.querySelectorAll('dialog')) {
  const shut = () => (dialog === viewer ? closeViewer() : dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target.closest('[data-close]')) shut();
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    shut();
  });
}

function openDirectory() {
  $('directory-list').replaceChildren(...shops.map(({ item, index }) => {
    const link = el('a', { href: `#${item.id}` }, el('span', { className: 'who', textContent: item.name }));
    if (item.price !== null) link.append(el('span', { className: 'dots' }), el('span', { textContent: money(item.price) }));
    if (index === nearest()) link.setAttribute('aria-current', 'true');
    link.addEventListener('click', (event) => {
      event.preventDefault();
      directory.close();
      goTo(index);
    });
    return el('li', {}, link);
  }));
  directory.showModal();
}

/* Photos up close */

function openViewer(shop, index, pane) {
  viewing = shop;
  const { photos } = shop.item;
  $('thumbs').replaceChildren(...(photos.length > 1 ? photos : []).map((file, i) => {
    const button = el('button', { type: 'button', ariaLabel: `Photo ${i + 1}` }, el('img', { src: `data/photos/${file}`, alt: '' }));
    button.addEventListener('click', () => showPhoto(i));
    return button;
  }));
  big = photos.map((file, i) => buildFigure(shop, file, i));
  track.replaceChildren(...big.map(({ figure }) => figure));
  for (const name of ['--frame', '--room', '--room-shade']) viewer.style.setProperty(name, shop.el.style.getPropertyValue(name));
  morph(pane, () => track.children[index].firstChild, () => {
    viewer.showModal();
    fitPhotos();
    track.scrollTo({ left: index * track.clientWidth, behavior: 'instant' });
    markPhoto();
    track.focus();
  });
}

// A photo on a plain background gets a display box here too, the same as in the shop but bigger.
function buildFigure(shop, file, i) {
  const { name, photos } = shop.item;
  const img = el('img', { src: `data/photos/${file}`, alt: `${name}, photo ${i + 1} of ${photos.length}` });
  const view = { figure: el('figure', {}, img), img };
  const dress = (photo) => {
    if (!photo.plain || !photo.small) return;
    const shadow = el('span', { className: 'shadow', hidden: true });
    const body = el('span', { className: 'body' });
    const box = el('div', { className: 'pane plain big' }, displayBox(), shadow, body);
    view.figure.replaceChildren(box);
    box.append(img);
    Object.assign(view, { el: box, shadow, body, photo });
    $('thumbs').children[i]?.classList.add('plain');
  };
  const known = shop.panes[i]?.photo;
  if (known) dress(known);
  else img.decode().then(() => dress(study(img))).then(fitPhotos).catch(() => {});
  return view;
}

function fitPhotos() {
  for (const view of big) {
    if (!view.el) continue;
    view.box = { w: view.el.clientWidth, h: view.el.clientHeight };
    fill(view);
  }
}
new ResizeObserver(fitPhotos).observe(track);

function closeViewer() {
  const index = photoIndex();
  const pane = viewing.panes[Math.min(index, viewing.panes.length - 1)].el;
  morph(track.children[index].firstChild, () => pane, () => viewer.close());
}

// Grows one picture into another where the browser can, and just switches where it cannot.
function morph(from, to, change) {
  if (!document.startViewTransition || calm.matches || !from) {
    change();
    return;
  }
  from.style.viewTransitionName = 'photo';
  let target;
  const { finished, ready } = document.startViewTransition(() => {
    from.style.viewTransitionName = '';
    change();
    target = to();
    if (target) target.style.viewTransitionName = 'photo';
  });
  ready.catch(() => {}); // The browser may skip the animation. The change still happens.
  finished.finally(() => { if (target) target.style.viewTransitionName = ''; });
}

const photoIndex = () => Math.round(track.scrollLeft / (track.clientWidth || 1));
const showPhoto = (i) => track.scrollTo({ left: i * track.clientWidth });

function markPhoto() {
  if (!viewing) return;
  const index = photoIndex();
  big.forEach((view, i) => {
    if (view.el) vary(view.el, '--look', clamp(track.scrollLeft / track.clientWidth - i, -1, 1) * 40, 0.5);
  });
  [...$('thumbs').children].forEach((thumb, i) => {
    if (i === index) thumb.setAttribute('aria-current', 'true');
    else thumb.removeAttribute('aria-current');
  });
  $('prev').disabled = index === 0;
  $('next').disabled = index >= viewing.item.photos.length - 1;
}

track.addEventListener('scroll', markPhoto, { passive: true });
track.addEventListener('click', (event) => {
  if (event.target.tagName !== 'IMG') closeViewer();
});
$('prev').addEventListener('click', () => showPhoto(photoIndex() - 1));
$('next').addEventListener('click', () => showPhoto(photoIndex() + 1));
viewer.addEventListener('keydown', (event) => {
  const step = arrow(event);
  if (!step) return;
  event.preventDefault();
  showPhoto(photoIndex() + step);
});

/* Opening time */

function say(message) {
  $('message').textContent = message;
  $('message').hidden = false;
}

try {
  const response = await loading;
  if (!response.ok) throw new Error(response.statusText);
  const items = (await response.json()).map((item) => ({ ...item, name: neat(item.name), description: neat(item.description) }));
  // Signs are measured to fit, so their typeface has to be here first.
  await Promise.all([document.fonts.load('800 40px Anybody'), document.fonts.load('400 16px Archivo')]).catch(() => {});

  document.documentElement.classList.toggle('flat', !street);
  shops = items.map(buildShop);
  row.append(...shops.map((shop) => shop.el));
  if (shops.length) {
    const total = items.reduce((sum, item) => sum + (item.price ?? 0), 0);
    const summary = `${items.length} ${items.length === 1 ? 'thing' : 'things'}${total ? `, ${money(total)} in all` : ''}`;
    if (shops.length > 1) {
      const button = el('button', { type: 'button', textContent: summary, title: 'See the whole list' });
      button.addEventListener('click', openDirectory);
      $('summary').append(button);
      $('steps').hidden = false;
    } else {
      $('summary').textContent = summary;
    }
    layout();
    goToAddress('instant');
    stoodAt = nearest();
    arrive();
    new ResizeObserver(layout).observe(stage);
    for (const query of [walkable, sideways]) query.addEventListener('change', layout);
    calm.addEventListener('change', refreshAll);
    requestAnimationFrame(frame);
  } else {
    say('Nothing here yet.');
  }
} catch (error) {
  console.error(error);
  say('The wishlist could not be loaded. Refresh the page to try again.');
}
