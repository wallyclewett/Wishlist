# Wishlist

A static site showing things the owner wants to buy. The owner adds items by asking Claude Code. There is no build step and nothing to install: `public/` is the whole site.

- `public/data/items.json`: the list, in the order shown
- `public/data/photos/`: the photos
- `check.js`: checks the data (`npm test`)
- `npm start`: shows the site at http://localhost:3000

## Adding an item

Put new items at the top of `items.json`:

```json
{
  "id": "short-name",
  "name": "Full product name",
  "price": 249.95,
  "link": "https://shop.example/product",
  "description": "What it is and why it's wanted.",
  "photos": ["short-name-1.jpg", "short-name-2.jpg"]
}
```

- `id`: lower-case words joined by hyphens. It is the item's web address (`/#short-name`), so don't change it later.
- `price`: Australian dollars, as a number. Use `null` if unknown. If the shop lists another currency, ask the owner.
- `link`: the product page, without tracking parameters such as `utm_source`.
- `description`: one to three plain sentences in Australian English. Use the owner's words if they gave any. Don't paste the shop's marketing copy.
- `photos`: the first is the cover. Aim for three to five. Use `[]` if there are none.

Take the name, price and photos from the product page or the owner. Never guess a price or use a photo of a different product. If the page or its photos can't be reached, say so and ask the owner to attach photos or give the details.

Shrink each photo before saving it, to keep the repo small:

```sh
convert SOURCE -auto-orient -resize '1600x1600>' -background white -flatten -strip -quality 82 public/data/photos/short-name-1.jpg
```

Look at each saved photo to confirm it shows the right product. Then run `npm test`, commit and push.

## Removing an item

Delete its entry and its photos. `npm test` reports any photo left behind.
