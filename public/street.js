// Paints the night street behind the shopfronts: tiled walls, window glow and wet pavement.
// The windows themselves are ordinary HTML. This file is told where they are and what they show,
// draws them small onto a "light map", and a shader reflects that map in the ground.

const MAP_SCALE = 0.5; // Light map pixels per CSS pixel. The reflection is soft, so half is plenty.
const MAP_MARGIN = 240; // How far past the edges of the screen the map reaches, in CSS pixels.
const MAX_SHOPS = 4;
const MAX_DROPS = 10;
const TILE = [15, 118]; // Wall tiles, in CSS pixels.
export const DEPTH = 1500; // How far we stand from the shopfronts.

const VERTEX = `#version 300 es
in vec2 at;
void main() { gl_Position = vec4(at, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;

uniform vec2 uSize;        // The painted area, in CSS pixels.
uniform float uScale;      // Canvas pixels per CSS pixel.
uniform float uGround;     // Where the wall meets the pavement, from the top.
uniform float uEye;        // Eye level, from the top. Lines on the ground run towards it.
uniform float uCamera;     // How far along the street we stand.
uniform float uTime;
uniform sampler2D uMap;    // The lights, drawn flat.
uniform vec4 uMapBox;      // The area the map covers: x, y, width, height.
uniform vec3 uPaint[${MAX_SHOPS}];  // Tile colour of each shop in sight.
uniform float uEdge[${MAX_SHOPS}];  // Where each shop starts, along the street.
uniform vec4 uFront[${MAX_SHOPS}];  // Shopfronts: x, y, width, height. The page covers these.
uniform vec3 uDrops[${MAX_DROPS}];  // Ripples: place on the ground (x, z) and age in seconds.
out vec4 colour;

const float DEPTH = ${DEPTH.toFixed(1)};
const vec2 TILE = vec2(${TILE.map((v) => v.toFixed(1)).join(', ')});

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 71.7)); }

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p) {
  return noise(p) * 0.5 + noise(p * 2.03 + 9.1) * 0.27 + noise(p * 4.1 + 3.7) * 0.15 + noise(p * 8.3) * 0.08;
}

vec3 lights(vec2 p, float blur) {
  return textureLod(uMap, (p - uMapBox.xy) / uMapBox.zw, blur).rgb;
}
// High blur levels are blocky, so average a few spots.
vec3 glow(vec2 p, float blur) {
  float r = exp2(blur) / ${MAP_SCALE.toFixed(1)} * 0.6;
  return (lights(p, blur) * 2.0 + lights(p + vec2(r, 0), blur) + lights(p - vec2(r, 0), blur)
    + lights(p + vec2(0, r), blur) + lights(p - vec2(0, r), blur)) / 6.0;
}
float bright(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

vec3 paintAt(float x, out float edge) {
  vec3 paint = uPaint[0];
  edge = 1e4;
  for (int i = 0; i < ${MAX_SHOPS}; i++) {
    if (x >= uEdge[i]) paint = uPaint[i];
    edge = min(edge, abs(x - uEdge[i]));
  }
  return paint;
}

vec3 wall(vec2 p) {
  float x = p.x + uCamera, edge;
  vec3 paint = paintAt(x, edge);

  // Glazed tiles. Each leans a little, so each catches the light its own way.
  vec2 t = vec2(x, uGround - p.y) / TILE;
  vec2 id = floor(t), f = fract(t);
  vec2 near = min(f, 1.0 - f) * TILE;
  float px = 1.0 / uScale;
  float grout = smoothstep(0.2, 0.8 + px, near.x) * smoothstep(0.2, 0.8 + px, near.y);
  float shade = hash(id + 4.0);
  // The face is slightly rounded, so light slides across it.
  vec2 bulge = (f - 0.5) * 2.0;
  vec2 slope = (hash2(id) - 0.5) * 0.7 + vec2(bulge.x * 0.9, sign(bulge.y) * smoothstep(0.86, 1.0, abs(bulge.y)));

  vec3 halo = glow(p, 5.2) * 0.3 + glow(p, 6.4) * 0.45 + glow(p, 7.6) * 0.55;
  const float REACH = 46.0;
  vec2 lean = vec2(
    bright(lights(p + vec2(REACH, 0), 6.0)) - bright(lights(p - vec2(REACH, 0), 6.0)),
    bright(lights(p + vec2(0, REACH), 6.0)) - bright(lights(p - vec2(0, REACH), 6.0)));
  float facing = clamp(-dot(slope, lean) * 5.0, -0.8, 1.0);

  float lum = bright(halo);
  halo *= lum / (lum + 0.11); // Let the light die away quickly, as it does at night.
  vec3 lit = paint * (0.82 + 0.36 * shade) * (0.075 + halo * 3.6 * (1.0 + 0.6 * facing));
  // The glaze mirrors a smear of the nearest light.
  float gloss = pow(1.0 - abs(bulge.x - 0.25 + 0.4 * (shade - 0.5)), 6.0);
  lit += halo * gloss * 0.16 + lights(p + slope * vec2(130.0, 170.0), 4.8) * 0.035 * lum;
  lit *= mix(0.28, 1.0, grout);
  lit *= smoothstep(1.0, 6.0, edge) * 0.85 + 0.15;
  return lit;
}

vec3 ground(vec2 p) {
  // Where on the ground are we looking?
  float below = p.y - uGround;
  float far = (uGround - uEye) / (p.y - uEye); // 1 at the wall, smaller towards us.
  vec2 g = vec2((p.x - uSize.x * 0.5) * far + uSize.x * 0.5 + uCamera, (1.0 - far) * DEPTH);
  float away = g.y / DEPTH;

  // Large pavers, each laid a touch off level.
  vec2 slab = vec2(230.0, 170.0);
  vec2 s = g / slab;
  float row = floor(s.y);
  s.x += 0.5 * mod(row, 2.0);
  vec2 id = floor(s), f = fract(s);
  vec2 rim = min(f, 1.0 - f) * slab;
  vec2 fine = fwidth(g) * 0.75;
  float joint = min(smoothstep(1.5, 3.5 + fine.x, rim.x), smoothstep(1.5, 3.5 + fine.y, rim.y));
  vec2 lean = hash2(id) - 0.5;

  // Water lies where the ground dips.
  float dip = cloud(g * vec2(0.0036, 0.0052) + 2.3) + (hash(id + 11.0) - 0.5) * 0.1;
  float puddle = smoothstep(0.5, 0.56, dip);
  float grain = hash(floor(g * 0.9)) - 0.5;
  float pebble = noise(g * 0.35) - 0.5;

  // Ripples bend the water.
  vec2 wave = vec2(0);
  for (int i = 0; i < ${MAX_DROPS}; i++) {
    float age = uDrops[i].z;
    if (age <= 0.0 || age > 2.6) continue;
    vec2 to = g - uDrops[i].xy;
    float r = length(to);
    float ring = r - age * 120.0;
    float fade = exp(-ring * ring / 500.0) * exp(-age * 1.7) * smoothstep(0.0, 0.08, age);
    wave += to / max(r, 1.0) * sin(ring * 0.24) * fade * 26.0;
  }
  vec2 swell = vec2(noise(g * 0.012 + uTime * 0.25), noise(g * 0.012 + 40.0 - uTime * 0.22)) - 0.5;

  // The mirror image, first in the film of water on the pavers, then in the puddles.
  vec2 bend = lean * vec2(150.0, 210.0) * away + vec2(pebble, grain * 0.7) * (8.0 + 60.0 * away) + wave;
  float spread = 10.0 + 210.0 * away;
  vec3 film = vec3(0);
  float total = 0.0;
  float dither = hash(p * uScale + 0.5);
  for (int i = 0; i < 9; i++) {
    float k = (float(i) + dither) / 4.5 - 1.0;
    float w = exp(-2.6 * k * k);
    vec2 q = vec2(p.x + bend.x + k * spread * 0.12, uGround - below - bend.y + k * spread);
    q.y = min(q.y, uGround - 1.0);
    film += w * lights(q, 2.2 + 2.0 * away);
    total += w;
  }
  film /= total;

  vec3 mirror = vec3(0);
  vec2 still = swell * (3.0 + 26.0 * away) + wave;
  for (int i = 0; i < 4; i++) {
    float k = (float(i) + dither) / 2.0 - 1.0;
    mirror += lights(vec2(p.x + still.x, uGround - below - still.y + k * (2.0 + 26.0 * away)), 0.6 + 1.2 * away);
  }
  mirror *= 0.25;

  // Water reflects more at a low angle, so the far side of the pavement is the brightest.
  float shine = mix(1.0, 0.34, smoothstep(0.0, 0.5, away));
  float edge;
  vec3 paint = paintAt(p.x + uCamera, edge);
  vec3 pool = glow(vec2(p.x, uGround - 90.0), 6.0) * exp(-away * 3.4);
  vec3 stone = vec3(0.014, 0.0155, 0.02) * (0.8 + 0.5 * hash(id) + grain * 0.7 + pebble * 0.6);
  vec3 dry = stone + pool * vec3(0.09, 0.085, 0.08) * (0.8 + grain * 0.6);
  dry += paint * 0.05 * exp(-away * 5.0);
  vec3 wet = dry + film * shine * (0.56 + grain * 0.24 + pebble * 0.24);
  wet *= mix(0.45, 1.0, joint);
  vec3 pond = stone * 0.3 + mirror * shine * 0.92 + paint * 0.05;
  vec3 c = mix(wet, pond, puddle);
  // A lit rim where the water meets the stone, and shade against the wall.
  c += mirror * shine * 0.35 * smoothstep(0.48, 0.52, dip) * (1.0 - smoothstep(0.52, 0.57, dip));
  c *= smoothstep(-4.0, 14.0, below) * 0.6 + 0.4;
  return c;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uScale - gl_FragCoord.y) / uScale;
  for (int i = 0; i < ${MAX_SHOPS}; i++) {
    vec2 q = abs(p - uFront[i].xy - uFront[i].zw * 0.5) - uFront[i].zw * 0.5;
    if (max(q.x, q.y) < -2.0) { colour = vec4(0, 0, 0, 1); return; } // Hidden, so save the work.
  }
  vec3 c = p.y < uGround ? wall(p) : ground(p);
  c = c / (1.0 + 0.35 * bright(c)); // Keep the brightest spots from burning out.
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  c += (hash(gl_FragCoord.xy + fract(uTime) * 60.0) - 0.5) / 160.0; // Hides banding in the dark.
  colour = vec4(c, 1.0);
}`;

// Gets the graphics card ready. Returns a function that looks up uniforms, or null if it cannot be done.
function setUp(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const at = gl.getAttribLocation(program, 'at');
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const places = {};
  return (name) => (places[name] ??= gl.getUniformLocation(program, name));
}

const FAST = 12; // Milliseconds a paint may take before the quality drops.
const SLOW = 40; // If the lowest quality still takes this long, the water should hold still.

// Returns null if the browser cannot do it. `onRestore` is called when the picture has to be painted again.
export function createStreet(onRestore) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
  let uniform = gl && setUp(gl);
  if (!uniform) return null;

  // Phones take the graphics card away from pages in the background, and give it back later.
  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    uniform = setUp(gl);
    onRestore();
  });

  const map = document.createElement('canvas');
  const pen = map.getContext('2d');
  let quality = Math.min(devicePixelRatio || 1, 1.5); // Canvas pixels per CSS pixel.
  let paints = 0;
  let timings = [];
  let measuring = true;

  return {
    canvas,

    slow: false, // True if this computer is too slow for moving water.

    // scene: { width, height, ground, eye, camera, time, shops: [{ start, tile, front }], drops, draw(pen) }
    paint(scene) {
      const { width, height } = scene;
      if (gl.isContextLost() || scene.ground < 1) return;
      const w = Math.round(width * quality);
      const h = Math.round(height * quality);
      if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });

      const box = [-MAP_MARGIN, 0, width + MAP_MARGIN * 2, scene.ground];
      const mapWidth = Math.ceil(box[2] * MAP_SCALE);
      const mapHeight = Math.ceil(box[3] * MAP_SCALE);
      if (map.width !== mapWidth || map.height !== mapHeight) Object.assign(map, { width: mapWidth, height: mapHeight });
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.globalAlpha = 1;
      pen.globalCompositeOperation = 'source-over';
      pen.fillStyle = '#000';
      pen.fillRect(0, 0, mapWidth, mapHeight);
      pen.setTransform(MAP_SCALE, 0, 0, MAP_SCALE, MAP_MARGIN * MAP_SCALE, 0);
      scene.draw(pen);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, map);
      gl.generateMipmap(gl.TEXTURE_2D);

      const tiles = new Float32Array(MAX_SHOPS * 3);
      const edges = new Float32Array(MAX_SHOPS).fill(1e7);
      const fronts = new Float32Array(MAX_SHOPS * 4).fill(-1e6);
      scene.shops.slice(0, MAX_SHOPS).forEach((shop, i) => {
        tiles.set(shop.tile, i * 3);
        edges[i] = shop.start;
        fronts.set([shop.front.x, shop.front.y, shop.front.w, shop.front.h], i * 4);
      });
      const drops = new Float32Array(MAX_DROPS * 3);
      scene.drops.slice(-MAX_DROPS).forEach(({ x, z, age }, i) => drops.set([x, z, age], i * 3));

      gl.viewport(0, 0, w, h);
      gl.uniform2f(uniform('uSize'), width, height);
      gl.uniform1f(uniform('uScale'), w / width);
      gl.uniform1f(uniform('uGround'), scene.ground);
      gl.uniform1f(uniform('uEye'), scene.eye);
      gl.uniform1f(uniform('uCamera'), scene.camera);
      gl.uniform1f(uniform('uTime'), scene.time);
      gl.uniform4f(uniform('uMapBox'), ...box);
      gl.uniform3fv(uniform('uPaint'), tiles);
      gl.uniform1fv(uniform('uEdge'), edges);
      gl.uniform4fv(uniform('uFront'), fronts);
      gl.uniform3fv(uniform('uDrops'), drops);

      const start = performance.now();
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Time a few of the first moving pictures, and paint more coarsely if they take too long.
      // Reading a pixel back makes the browser wait for the paint to finish.
      if (!measuring || !scene.time || ++paints < 4) return;
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      timings.push(performance.now() - start);
      const best = Math.min(...timings);
      if (best > FAST && best < SLOW && timings.length < 3) return; // It may only be busy. Try again.
      timings = [];
      if (best <= FAST || quality === 0.5) {
        measuring = false;
        this.slow = best > SLOW;
      } else {
        quality = Math.max(0.5, quality * (best > SLOW ? 0.5 : 0.75));
      }
    },
  };
}
