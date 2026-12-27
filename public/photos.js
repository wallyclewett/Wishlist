// Looks at a photo and works out how to show it in a window.
// Most shop photos sit on plain white. Those get their background taken out,
// so the product can stand in the window. Other photos fill the window as they are.

const LOOK = 240; // Photos are studied at this width, in pixels.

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
  const differs = (i, by) => Math.max(...back.map((v, c) => Math.abs(data[i + c] - v))) > by;
  const plain = Math.min(...back) > 222 && edge.filter((i) => !differs(i, 9)).length > edge.length * 0.62;

  let box = { left: 0, top: 0, right: 1, bottom: 1 };
  const touches = { left: false, top: false, right: false, bottom: false };
  let lift = 1;
  if (plain) {
    let [left, top, right, bottom] = [width, height, 0, 0];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!differs(at(x, y), 26)) continue;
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

  return { small: canvas, plain, box, touches, lift, ratio: img.naturalWidth / img.naturalHeight, tint: tintOf(data) };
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
  const spare = 1.09; // A little extra on every side, so the photo can shift as you walk past.
  if (!plain) {
    const w = Math.max(width, height * ratio) * spare;
    return { x: (width - w) / 2, y: (height - w / ratio) / 2, w, h: w / ratio, stands: false };
  }

  // Anything cut off by the edge of the photo has to be cut off by the edge of the window too.
  const across = touches.left || touches.right;
  const down = touches.top || touches.bottom;
  const fit = Math.min((width * 0.84) / (box.right - box.left), ((height * 0.76) / (box.bottom - box.top)) * ratio);
  const w = Math.max(across ? width * spare : 0, down ? height * ratio * spare : 0) || fit;
  const h = w / ratio;
  const settle = (size, room, from, to, low, high, ideal) => {
    if (size >= room) return Math.min(0, Math.max(room - size, room / 2 - ((from + to) / 2) * size));
    if (low !== high) return low ? 0 : room - size;
    return ideal;
  };
  return {
    x: settle(w, width, box.left, box.right, touches.left, touches.right, width / 2 - ((box.left + box.right) / 2) * w),
    y: settle(h, height, box.top, box.bottom, touches.top, touches.bottom, height * FLOOR - box.bottom * h),
    w,
    h,
    stands: !across && !down,
  };
}
