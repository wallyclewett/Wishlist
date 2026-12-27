const $ = (id) => document.getElementById(id);
const detail = $('detail');
const track = $('track');
let items = [];

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const photoSrc = (photo) => `data/photos/${photo}`;
const noPhoto = () => el('span', { className: 'no-photo', textContent: 'No photo yet' });

function money(amount) {
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

/* The grid */

function renderGrid() {
  $('grid').replaceChildren(...items.map((item) => {
    const photo = el('div', { className: 'photo' }, item.photos.length
      ? el('img', { src: photoSrc(item.photos[0]), alt: '', loading: 'lazy' })
      : noPhoto());
    if (item.price !== null) photo.append(el('span', { className: 'tag', textContent: money(item.price) }));
    return el('li', {}, el('a', { className: 'card', href: `#${item.id}` }, photo, el('h2', { textContent: item.name })));
  }));

  const total = items.reduce((sum, item) => sum + (item.price ?? 0), 0);
  $('summary').textContent = items.length
    ? `${items.length} ${items.length === 1 ? 'thing' : 'things'}${total ? `, ${money(total)} in all` : ''}`
    : '';
  $('message').hidden = items.length > 0;
  $('message').textContent = 'Nothing here yet.';
}

/* One item. The address holds its id, so each item has its own link. */

function showFromAddress() {
  const item = items.find(({ id }) => id === location.hash.slice(1));
  if (!item) {
    if (detail.open) detail.close();
    return;
  }
  $('detail-name').textContent = item.name;
  $('detail-price').textContent = item.price === null ? '' : money(item.price);
  $('detail-price').hidden = item.price === null;
  $('detail-description').textContent = item.description;
  $('detail-description').hidden = !item.description;
  $('detail-link').href = item.link;
  $('detail-link').textContent = `Buy at ${new URL(item.link).hostname.replace(/^www\./, '')}`;

  const { photos } = item;
  const several = photos.length > 1;
  track.replaceChildren(...(photos.length
    ? photos.map((photo, i) => el('img', { src: photoSrc(photo), alt: `${item.name}, photo ${i + 1} of ${photos.length}` }))
    : [noPhoto()]));
  $('thumbs').hidden = $('prev').hidden = $('next').hidden = !several;
  $('thumbs').replaceChildren(...(several ? photos : []).map((photo, i) => {
    const button = el('button', { type: 'button', ariaLabel: `Photo ${i + 1}` }, el('img', { src: photoSrc(photo), alt: '' }));
    button.addEventListener('click', () => goToPhoto(i));
    return button;
  }));

  if (!detail.open) detail.showModal();
  detail.scrollTop = 0;
  track.scrollTo({ left: 0, behavior: 'instant' });
  markPhoto();
}

const photoIndex = () => Math.round(track.scrollLeft / (track.clientWidth || 1));
const goToPhoto = (i) => track.scrollTo({ left: i * track.clientWidth });

function markPhoto() {
  const index = photoIndex();
  [...$('thumbs').children].forEach((thumb, i) => {
    if (i === index) thumb.setAttribute('aria-current', 'true');
    else thumb.removeAttribute('aria-current');
  });
  $('prev').disabled = index === 0;
  $('next').disabled = index >= track.children.length - 1;
}

track.addEventListener('scroll', markPhoto);
$('prev').addEventListener('click', () => goToPhoto(photoIndex() - 1));
$('next').addEventListener('click', () => goToPhoto(photoIndex() + 1));
detail.addEventListener('keydown', (event) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!step) return;
  event.preventDefault();
  goToPhoto(photoIndex() + step);
});
detail.addEventListener('click', (event) => {
  // The close button, or the dark area around the dialog.
  if (event.target === detail || event.target.closest('[data-close]')) detail.close();
});
detail.addEventListener('close', () => {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
});
window.addEventListener('hashchange', showFromAddress);

try {
  const response = await fetch('data/items.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(response.statusText);
  items = await response.json();
  renderGrid();
  showFromAddress();
} catch (error) {
  console.error(error);
  $('message').hidden = false;
  $('message').textContent = 'Could not load the wishlist. Refresh the page to try again.';
}
