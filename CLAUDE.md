# Wishlist

A static site showing things the owner and their family want: photos, name, price, description and a link. The owner adds items by asking Claude Code. There is no build step and nothing to install: `docs/` is the whole site. GitHub Pages only serves a folder with that name, so don't rename it.

- `docs/data/items.json`: the list, in the order shown
- `docs/data/people.json`: whose lists there are, in the order shown
- `docs/data/photos/`: the photos
- `check.js`: checks the data (`npm test`)
- `npm start`: shows the site at http://localhost:3000

## Adding an item

Put new items at the top of `items.json`:

```json
{
  "id": "short-name",
  "for": "wally",
  "name": "Product name",
  "price": 249.95,
  "link": "https://shop.example/product",
  "description": "What it is and why it's wanted.",
  "photos": ["short-name-1.jpg", "short-name-2.jpg"]
}
```

- `id`: lower-case words joined by hyphens. It is the item's web address (`/#short-name`), so don't change it later.
- `for`: whose list it goes on, as an `id` from `people.json`. "My wishlist" means the owner's, `wally`. If it isn't clear whose it is, ask.
- `name`: set in large type, so keep it short. Use the brand and product, and leave out sizes, colours and model codes unless they matter.
- `price`: Australian dollars, as a number. Use `null` if unknown, and the page leaves the price out. If the shop lists another currency, ask the owner.
- `link`: the product page, without tracking parameters such as `utm_source`.
- `description`: one to three plain sentences in Australian English, under about 200 characters. Use the owner's words if they gave any. Don't paste the shop's marketing copy.
- `photos`: aim for three to five. Use `[]` if there are none.

Take the name, price and photos from the product page or the owner. Never guess a price or use a photo of a different product. If the page or its photos can't be reached, say so and ask the owner to attach photos or give the details.

### Choosing photos

- The first photo is the biggest, and its main colour tints the tiles. A photo of the thing in use, or somewhere with some atmosphere, looks best there.
- Photos on a plain white background are shown on a tinted tile, scaled to fit. Leave the white space around the product: don't crop it.
- Other photos fill their tile, which trims their edges. Choose ones with the product near the middle.
- Avoid photos with text or watermarks on them, and collages.
- If a photo has white bars above and below it, or at its sides, cut them off: `-shave 0x100` takes 100 pixels off the top and the bottom.
- The first seven get a tile each. Any more can be seen by opening a photo.

Shrink each photo before saving it, to keep the repo small:

```sh
convert SOURCE -auto-orient -resize '1600x1600>' -background white -flatten -strip -quality 82 docs/data/photos/short-name-1.jpg
```

Look at each saved photo to confirm it shows the right product. Then run `npm test`, look at the site, commit, and put it live.

## Going live

GitHub Pages serves `main` at https://wallyclewett.github.io/wishlist/ and updates it a few minutes after each push.

New items go straight to `main`. The owner has given permission for this, so don't ask first and don't open a pull request:

```sh
git fetch origin main && git merge --no-edit origin/main && npm test && git push origin HEAD:main
```

If `items.json` conflicts, keep both sides' items. Once the new item shows up in https://wallyclewett.github.io/wishlist/data/items.json, give the owner its link, such as https://wallyclewett.github.io/wishlist/#short-name.

The permission covers new items only. If the branch holds anything else, such as a design change, ask before it goes to `main`.

## People

Each person in `people.json` has an `id` and a `name`, and gets a link beside the title. The `id` is the address of their list (`/#lauren`), so don't change it later, and don't give a person and an item the same one.

This site and its repo are public. The owner chose the names in `people.json`, so use the children's names only as they appear there. Never put their surnames, ages, birthdays, school or photos in the site, commit messages or branch names.

## Removing an item

Delete its entry and its photos. `npm test` reports any photo left behind.

## Changing the design

The owner wants it to look great but stay calm. An earlier version, a street of shops at night, was "too over the top". Big photos, good type and white space do the work here. The only colour comes from the photos, and the only movement is a photo fading in or opening.

- `app.js`: builds the list, shows one person's things or everyone's, puts photos in their tiles and opens them up close.
- `photos.js`: works out whether a photo has a plain background, where the product is, its main colour, and where it goes in its tile.
- `style.css`: the look. The small photos sit beside the main one on computers, and below it on phones and tablets.

Check any change at phone, tablet and desktop sizes, with one item and with several, and with reduced motion on.
