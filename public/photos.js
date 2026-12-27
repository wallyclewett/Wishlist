// Looks at a photo and works out how to show it in a window.
// Most shop photos sit on plain white. Those get their background taken out,
// so the product can stand in the window. Other photos fill the window as they are.

const LOOK = 240; // Photos are studied at this width, in pixels.

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export function study(img) {
  try {
    return examine(img);
  } catch {
    // Some browsers do not let pages read pictures. Show the photo as it is, without a reflection.
    return {
      small: null,
      plain: false,
      box: { left: 0, top: 0, right: 1, bottom: 1 },
      touches: { left: false, top: false, right: false, bottom: false },
      lift: 1,
      ratio: img.naturalWidth / img.naturalHeight,
      tint: { chroma: 0.05, hue: 75 },
    };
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
  const picture = pen.getImageData(0, 0, width, height);
  const { data } = picture;
  const at = (x, y) => (y * width + x) * 4;

  // The background is whatever colour most of the edge is.
  const edge = [];
  for (let x = 0; x < width; x++) edge.push(at(x, 0), at(x, height - 1));
  for (let y = 0; y < height; y++) edge.push(at(0, y), at(width - 1, y));
  const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1];
  const back = [0, 1, 2].map((c) => middle(edge.map((i) => data[i + c])));
  const difference = (i) => Math.max(Math.abs(data[i] - back[0]), Math.abs(data[i + 1] - back[1]), Math.abs(data[i + 2] - back[2]));
  const plain = Math.min(...back) > 222 && edge.filter((i) => difference(i) <= 9).length > edge.length * 0.62;

  let box = { left: 0, top: 0, right: 1, bottom: 1 };
  const touches = { left: false, top: false, right: false, bottom: false };
  let lift = 1;
  let body = null;
  if (plain) {
    body = outline(width, height, (i) => difference(i * 4));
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
    if (right > left) box = { left: left / width, top: top / height, right: right / width, bottom: bottom / height };
    touches.left = box.left < 0.012;
    touches.top = box.top < 0.012;
    touches.right = box.right > 0.988;
    touches.bottom = box.bottom > 0.988;
    lift = 255 / (Math.min(...back) - 2); // Brightens an off-white background to pure white.
    for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) data[i + c] *= lift;
    pen.putImageData(picture, 0, 0);
  }

  return { small: canvas, plain, body, box, touches, lift, ratio: img.naturalWidth / img.naturalHeight, tint: tintOf(data) };
}

// The shape of the product, as a stencil. The background floods in from the edges of the photo, and each spot
// scores the strongest barrier the flood had to cross to get there. So a pale patch in the middle of a product
// counts as solid, and where a product fades to white its stencil fades out as well.
function outline(width, height, difference) {
  const barrier = new Int16Array(width * height).fill(-1);
  const waiting = Array.from({ length: 256 }, () => []);
  const reach = (i, crossed) => {
    if (barrier[i] >= 0) return;
    barrier[i] = Math.max(crossed, difference(i));
    waiting[barrier[i]].push(i);
  };
  for (let x = 0; x < width; x++) for (const y of [0, height - 1]) reach(y * width + x, 0);
  for (let y = 0; y < height; y++) for (const x of [0, width - 1]) reach(y * width + x, 0);
  waiting.forEach((spots, crossed) => {
    for (const i of spots) { // The list grows as we go.
      const x = i % width;
      if (x > 0) reach(i - 1, crossed);
      if (x < width - 1) reach(i + 1, crossed);
      if (i >= width) reach(i - width, crossed);
      if (i < width * (height - 1)) reach(i + width, crossed);
    }
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d');
  const shape = pen.createImageData(width, height);
  for (let i = 0; i < barrier.length; i++) {
    // The weakest of its neighbours decides, which keeps the stencil just inside the real edge.
    const x = i % width;
    const weakest = Math.min(barrier[i], barrier[x ? i - 1 : i], barrier[x < width - 1 ? i + 1 : i], barrier[i - width] ?? 255, barrier[i + width] ?? 255);
    shape.data[i * 4 + 3] = clamp((weakest - 3) * 15, 0, 255);
  }
  pen.putImageData(shape, 0, 0);
  return `url(${canvas.toDataURL()})`;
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

// OKLCH to linear red, green and blue, which is what the shader works in.
export function toLinear([light, chroma, hue]) {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => Math.min(1, Math.max(0, v)));
}

// The same, as a colour for CSS and canvas.
export function toCss(oklch) {
  const [r, g, b] = toLinear(oklch).map((v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)));
  return `rgb(${r}, ${g}, ${b})`;
}

const FLOOR = 0.925; // How far down the window things stand.

// Where the photo goes in a window of this size, in pixels from the window's top left corner.
// `stands` is true when the product stands free on the floor of the window.
export function place(photo, width, height) {
  const { ratio, plain, box, touches } = photo;
  const spare = width * 0.045; // A little extra at the sides, so the photo can shift as you walk past.
  if (!plain) {
    const w = Math.max(width, height * ratio) * 1.09;
    return { x: (width - w) / 2, y: (height - w / ratio) / 2, w, h: w / ratio, stands: false };
  }

  let w = Math.min((width * 0.84) / (box.right - box.left), ((height * 0.76) / (box.bottom - box.top)) * ratio);
  // Anything cut off by the edge of the photo has to be cut off by the edge of the window too.
  if (touches.left && touches.right) w = Math.max(w, width + 2 * spare);
  if (touches.top) w = Math.max(w, height * ratio * (touches.bottom ? 1 : FLOOR / box.bottom));
  const h = w / ratio;
  const tooTall = (box.bottom - box.top) * h > height * 0.9;

  let x = width / 2 - ((box.left + box.right) / 2) * w;
  if (touches.right) x = Math.max(x, width - w + spare);
  if (touches.left) x = Math.min(x, -spare);
  let y = tooTall ? height / 2 - ((box.top + box.bottom) / 2) * h : height * FLOOR - box.bottom * h;
  if (touches.bottom) y = Math.max(y, height - h);
  if (touches.top) y = Math.min(y, 0);
  return { x, y, w, h, stands: !Object.values(touches).includes(true) };
}
