// Checks the wishlist data. Run it with "npm test" after every change to the list.
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, 'public/data'));
const photosDir = path.join(dataDir, 'photos');
const MAX_PHOTO_KB = 600;
const MAX_NAME = 80; // Characters that fit on a shop's sign.
const MAX_DESCRIPTION = 300; // Characters that fit on a shop's door.
const FIELDS = ['id', 'name', 'price', 'link', 'description', 'photos'];

const problems = [];
const items = JSON.parse(fs.readFileSync(path.join(dataDir, 'items.json'), 'utf8'));
const ids = new Set();
const used = new Set();

items.forEach((item, i) => {
  const check = (ok, message) => ok || problems.push(`${item.id ?? `item ${i + 1}`}: ${message}`);
  const isWebLink = URL.canParse(item.link) && /^https?:$/.test(new URL(item.link).protocol);

  check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(item.id), 'id must be lower-case words joined by hyphens');
  check(!ids.has(item.id), 'id is used twice');
  check(typeof item.name === 'string' && item.name.trim(), 'name is missing');
  check(!(item.name?.length > MAX_NAME), `name is over ${MAX_NAME} characters`);
  check(item.price === null || (Number.isFinite(item.price) && item.price >= 0), 'price must be a number, or null if unknown');
  check(isWebLink, 'link must be a full http(s) address');
  check(typeof item.description === 'string', 'description must be text');
  check(!(item.description?.length > MAX_DESCRIPTION), `description is over ${MAX_DESCRIPTION} characters`);
  check(Array.isArray(item.photos), 'photos must be a list');
  for (const key of Object.keys(item)) check(FIELDS.includes(key), `unknown field "${key}"`);
  ids.add(item.id);

  for (const photo of Array.isArray(item.photos) ? item.photos : []) {
    const file = path.join(photosDir, photo);
    used.add(photo);
    check(/^[a-z0-9-]+\.(jpg|png|webp)$/.test(photo), `photo name "${photo}" must be lower case and end in .jpg, .png or .webp`);
    if (!fs.existsSync(file)) check(false, `photo "${photo}" is not in the photos folder`);
    else check(fs.statSync(file).size <= MAX_PHOTO_KB * 1024, `photo "${photo}" is over ${MAX_PHOTO_KB} KB`);
  }
});

for (const file of fs.readdirSync(photosDir)) {
  if (!file.startsWith('.') && !used.has(file)) problems.push(`photo "${file}" is not used by any item`);
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`${items.length} items, all good.`);
