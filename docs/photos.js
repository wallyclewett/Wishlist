// Looks at a photo and works out how to show it.
// Most shop photos have a plain white background. Those are shown on the tile's own colour, with the
// product in the middle. Other photos fill the tile.

const LOOK = 240; // Photos are studied at this width, in pixels.

export function study(img) {
  try {
    return examine(img);
  } catch {
    return { plain: false, tint: null }; // Some browsers do not let pages read pictures.
  }
}

function examine(img) {
  const width = LOOK;
  const height = Math.max(1, Math.round((LOOK * img.naturalHeight) / img.naturalWidth));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.drawImage(img, 0, 0, width, height);
  const { data } = pen.getImageData(0, 0, width, height);
  const at = (x, y) => (y * width + x) * 4;

  // The background is whatever colour most of the edge is.
  const edge = [];
  for (let x = 0; x < width; x++) edge.push(at(x, 0), at(x, height - 1));
  for (let y = 0; y < height; y++) edge.push(at(0, y), at(width - 1, y));
  const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1];
  const back = [0, 1, 2].map((c) => middle(edge.map((i) => data[i + c])));
  const difference = (i) => Math.max(...back.map((value, c) => Math.abs(data[i + c] - value)));
  const plain = Math.min(...back) > 222 && edge.filter((i) => difference(i) <= 9).length > edge.length * 0.62;
  const tint = tintOf(data);
  if (!plain) return { plain, tint };

  // Where the product is, as shares of the photo.
  let [left, top, right, bottom] = [width, height, 0, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (difference(at(x, y)) <= 26) continue;
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
  }
  const box = right > left
    ? { left: left / width, top: top / height, right: right / width, bottom: bottom / height }
    : { left: 0, top: 0, right: 1, bottom: 1 };
  return {
    plain,
    tint,
    box,
    ratio: img.naturalWidth / img.naturalHeight,
    lift: 255 / (Math.min(...back) - 2), // Brightens an off-white background to pure white.
  };
}

// The main colour of a photo, leaning towards its most vivid parts.
function tintOf(data) {
  let [a, b, total] = [0, 0, 0];
  for (let i = 0; i < data.length; i += 16) {
    const lab = toOklab(data[i], data[i + 1], data[i + 2]);
    const weight = Math.hypot(lab[1], lab[2]) ** 1.5 * lab[0] + 1e-5;
    a += lab[1] * weight;
    b += lab[2] * weight;
    total += weight;
  }
  return { chroma: Math.hypot(a, b) / total, hue: (Math.atan2(b, a) * 180) / Math.PI };
}

function toOklab(...rgb) {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

// Where a photo on a plain background goes in a tile of this size, in pixels from the tile's top left corner.
export function place({ box, ratio }, width, height) {
  // A product cut off by the edge of its photo has to be cut off by the edge of the tile too.
  // Every other side gets a margin.
  const [left, top, right, bottom] = [box.left < 0.012, box.top < 0.012, box.right > 0.988, box.bottom > 0.988];
  const room = (low, high) => 1 - (low ? 0 : 0.13) - (high ? 0 : 0.13);
  const across = (width * room(left, right)) / (box.right - box.left);
  const down = ((height * room(top, bottom)) / (box.bottom - box.top)) * ratio;
  // A cut-off product may use some of the other margins too, so it does not cling to one edge of a half-empty tile.
  const stretch = (low, high) => (low && high ? Infinity : low || high ? 1.2 : 1);
  const fit = Math.min(across, down);
  const w = Math.max(fit, Math.min(fit * stretch(left, right), across), Math.min(fit * stretch(top, bottom), down));
  const h = w / ratio;
  const start = (size, length, from, to, low, high) => {
    if (low === high) return size / 2 - ((from + to) / 2) * length;
    return low ? 0 : size - length;
  };
  return { x: start(width, w, box.left, box.right, left, right), y: start(height, h, box.top, box.bottom, top, bottom), w, h };
}
