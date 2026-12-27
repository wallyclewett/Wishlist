// Signwriting. Each line is stretched or squeezed until it fills the space, using the width
// axis of the typeface, so a short name comes out wide and a long one comes out narrow.

const NARROW = 50; // The typeface runs from half to one and a half times its normal width.
const WIDE = 150;
const ruler = Object.assign(document.createElement('span'), { className: 'ruler' });

const known = new Map();

// Widths of a line, for each pixel of type size, at the narrow, normal and wide settings.
function widths(text) {
  if (!known.has(text)) {
    known.set(text, [NARROW, 100, WIDE].map((stretch) => {
      ruler.textContent = text;
      ruler.style.fontStretch = `${stretch}%`;
      return ruler.getBoundingClientRect().width / 100;
    }));
  }
  return known.get(text);
}

// Writes the text on the sign over as few lines as will fit. Each entry in `layouts` is a number
// of lines and the size of the type for that many, compared with the sign's own size.
export function writeSign(sign, text, layouts = [[1, 1]]) {
  sign.style.fontSize = '';
  document.body.append(ruler);
  const room = sign.clientWidth;
  const full = parseFloat(getComputedStyle(sign).fontSize);
  const words = text.split(/\s+/);

  let lines;
  let size;
  for (const [count, share] of layouts) {
    if (count > words.length) continue;
    lines = split(words, count).map((line) => ({ line, widths: widths(line) }));
    size = full * share;
    // Only settle for fewer lines if they need not be squeezed as far as they will go.
    if (lines.every(({ widths: [narrow, normal] }) => (narrow * 0.85 + normal * 0.15) * size <= room)) break;
  }
  size *= Math.min(1, room / Math.max(...lines.map(({ widths: [narrow] }) => narrow * size)));

  sign.style.fontSize = `${size}px`;
  sign.replaceChildren(...lines.flatMap(({ line, widths: [narrow, normal, wide] }, i) => {
    const want = room / size;
    const stretch = want < normal
      ? NARROW + ((100 - NARROW) * (want - narrow)) / (normal - narrow)
      : 100 + ((WIDE - 100) * (want - normal)) / (wide - normal);
    const span = Object.assign(document.createElement('span'), { textContent: line });
    span.style.fontStretch = `${Math.min(WIDE, stretch)}%`;
    // A short line may also grow a little.
    if (want > wide) span.style.fontSize = `${Math.min(1.4, want / wide)}em`;
    return i ? [' ', span] : [span];
  }));
  ruler.remove();
}

// Breaks words into lines so that the longest line is as short as it can be.
function split(words, count) {
  if (count === 1) return [words.join(' ')];
  let best = null;
  for (let i = 1; i <= words.length - count + 1; i++) {
    const lines = [words.slice(0, i).join(' '), ...split(words.slice(i), count - 1)];
    const longest = Math.max(...lines.map((line) => widths(line)[1]));
    if (!best || longest < best.longest) best = { lines, longest };
  }
  return best.lines;
}
