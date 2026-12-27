# Wishlist

A static site showing things the owner wants to buy, as a street of shops at night. The owner adds items by asking Claude Code. There is no build step and nothing to install: `public/` is the whole site.

- `public/data/items.json`: the list, in the order shown
- `public/data/photos/`: the photos
- `check.js`: checks the data (`npm test`)
- `npm start`: shows the site at http://localhost:3000

## Adding an item

Put new items at the top of `items.json`:

```json
{
  "id": "short-name",
  "name": "Product name",
  "price": 249.95,
  "link": "https://shop.example/product",
  "description": "What it is and why it's wanted.",
  "photos": ["short-name-1.jpg", "short-name-2.jpg"]
}
```

- `id`: lower-case words joined by hyphens. It is the item's web address (`/#short-name`), so don't change it later.
- `name`: this is the shop's sign, so keep it short. Use the brand and product, and leave out sizes, colours and model codes unless they matter.
- `price`: Australian dollars, as a number. Use `null` if unknown. If the shop lists another currency, ask the owner.
- `link`: the product page, without tracking parameters such as `utm_source`.
- `description`: one to three plain sentences in Australian English, under about 200 characters so it is easy to read on the shop's door. Use the owner's words if they gave any. Don't paste the shop's marketing copy.
- `photos`: aim for three to five. Use `[]` if there are none.

Take the name, price and photos from the product page or the owner. Never guess a price or use a photo of a different product. If the page or its photos can't be reached, say so and ask the owner to attach photos or give the details.

### Choosing photos

- The first photo gets the biggest window. A photo of the thing in use, or somewhere with some atmosphere, looks best there.
- Photos on a plain white background are cut out and stood in a lit display box. Leave the white space around the product: don't crop it.
- Avoid photos with text or watermarks on them, and collages.
- If a photo has white bars above and below it, or at its sides, cut them off: `-shave 0x100` takes 100 pixels off the top and the bottom.
- The first seven get a window each. Any more can be seen by opening a photo.

Shrink each photo before saving it, to keep the repo small:

```sh
convert SOURCE -auto-orient -resize '1600x1600>' -background white -flatten -strip -quality 82 public/data/photos/short-name-1.jpg
```

Look at each saved photo to confirm it shows the right product. Then run `npm test`, look at the site, commit and push.

## Removing an item

Delete its entry and its photos. `npm test` reports any photo left behind.

## Changing the design

- `app.js`: builds the shops, lights them, and handles walking along the street and opening photos. Shop colours are in `PAINTS`.
- `street.js`: the tiled wall and wet pavement, drawn with WebGL. It reflects a small drawing of the lit windows.
- `photos.js`: works out whether a photo has a plain background, the outline of the product, and where it goes in its window.
- `signs.js`: stretches each name to fill its sign.
- `style.css`: the shopfronts. There are three layouts, described there.

Check any change at phone, tablet and desktop sizes, with one item and with several, and with reduced motion on.
