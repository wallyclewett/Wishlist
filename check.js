// Checks the wishlist data. Run it with "npm test" after every change to the list.
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, 'docs/data'));
const photosDir = path.join(dataDir, 'photos');
const MAX_PHOTO_KB = 600;
const MAX_NAME = 80; // Characters. Names are set in large type.
const MAX_DESCRIPTION = 300; // Characters.
const FIELDS = ['id', 'for', 'name', 'price', 'link', 'description', 'photos'];

const problems = [];
const items = JSON.parse(fs.readFileSync(path.join(dataDir, 'items.json'), 'utf8'));
const people = JSON.parse(fs.readFileSync(path.join(dataDir, 'people.json'), 'utf8'));
const ids = new Set(['everyone']); // People and items share one set, as both are web addresses.
const used = new Set();

people.forEach((person, i) => {
  const check = (ok, message) => ok || problems.push(`person ${person.id ?? i + 1}: ${message}`);
  check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(person.id), 'id must be lower-case words joined by hyphens');
  check(!ids.has(person.id), 'id is used twice');
  check(typeof person.name === 'string' && person.name.trim(), 'name is missing');
  ids.add(person.id);
});

items.forEach((item, i) => {
  const check = (ok, message) => ok || problems.push(`${item.id ?? `item ${i + 1}`}: ${message}`);
  const isWebLink = URL.canParse(item.link) && /^https?:$/.test(new URL(item.link).protocol);

  check(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(item.id), 'id must be lower-case words joined by hyphens');
  check(!ids.has(item.id), 'id is used twice');
  check(people.some((person) => person.id === item.for), '"for" must be the id of someone in people.json');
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
