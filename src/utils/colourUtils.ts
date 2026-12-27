import { Colour } from "./types";

/** The colour read for each picture, one per picture wherever it is drawn: the hero, a card, a dialog. */
const map: Record<string, Colour> = {};

/**
 * Perceived brightness of a `#rrggbb` colour on a 0–255 scale, per ITU-R BT.709.
 *
 * Anything that does not parse as hex reads as 0: `parseInt` gives `NaN` and the bitwise
 * extractions coerce that to zero, so a malformed colour is indistinguishable from black.
 * Both are rejected by `isUsableColour`, so the two cases lead to the same place.
 */
export const luma = (hex: string) => {
  const rgb = parseInt(hex.replace("#", ""), 16);
  const r = (rgb >> 16) & 0xff;
  const g = (rgb >> 8) & 0xff;
  const b = (rgb >> 0) & 0xff;

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/**
 * Whether a colour sits far enough from both extremes to carry readable text.
 *
 * The window is 30 ≤ luma < 230. A colour outside it is discarded in favour of the averaging
 * algorithm, which lands nearer the middle of the range.
 */
export const isUsableColour = (hex: string) => {
  const value = luma(hex);
  return value >= 30 && value < 230;
};

/** Appends a hex alpha byte to a `#rrggbb` colour, e.g. `withAlpha(colour, "90")`. */
export const withAlpha = (hex: string, alpha: string) => (hex + alpha) as Colour;

/**
 * The one key both sides of the cache agree on.
 *
 * Colours are stored against `img.src`, which the DOM has already resolved and percent-encoded,
 * while a lookup from a domain model holds the raw sheet value — `…/Ted Lasso` against
 * `…/Ted%20Lasso`. The URL parser produces exactly what the DOM does and is a fixed point on its
 * own output, so putting both sides through it makes them meet. `encodeURI` cannot do the job: it
 * escapes `%` itself, so it corrupts the side that is already encoded.
 *
 * Unicode is not normalised, so the NFC and NFD spellings of one name stay distinct keys. That
 * matches the DOM, and both sides derive from the same sheet string, so they agree regardless.
 *
 * Banners are absolute URLs; a relative one throws, and keeping it raw leaves it missing the cache
 * rather than inventing a key for it.
 */
export const cacheKey = (url: string) => {
  try {
    return new URL(url).href;
  } catch {
    return url;
  }
};

/** The colour already read for a banner, if anything has read it this session. */
export const cachedColour = (src: string | undefined) => (src ? map[cacheKey(src)] : undefined);

/** Hands over the cached colour, or reads one off the image and hands that over once it arrives. */
export const extractColourFrom = (img: HTMLImageElement, onColour: (colour: Colour) => void) => {
  const cached = cachedColour(img.src);
  if (cached) {
    onColour(cached);
    return;
  }

  colourForImgAsync(img, onColour);
};

/**
 * One extraction per src at a time. The same banner is rendered by several cards, and each one
 * reading the canvas separately duplicates the decode; every subscriber gets the shared result.
 */
const inFlight = new Map<string, Promise<Colour | undefined>>();

const colourForImgAsync = (img: HTMLImageElement, onColour: (colour: Colour) => void) => {
  // Keyed the same way as `map`, so the two never disagree about what counts as one banner.
  const key = cacheKey(img.src);
  let pending = inFlight.get(key);
  if (!pending) {
    pending = extractColourFromImg(img, key).finally(() => inFlight.delete(key));
    inFlight.set(key, pending);
  }
  pending.then((colour) => colour && onColour(colour));
};

/**
 * A second pass costs one more decode and rescues an image whose pixels were not ready for the
 * first. Past that the failure is not transient and retrying in a loop just burns main thread.
 */
const READ_ATTEMPTS = 2;

/**
 * A picture's colour: its most vivid colour of substance (`vividColour`), and its dominant one where
 * it has none — a monochrome cover, a greyscale still.
 *
 * Vivid first because the colour is a ground laid beside the picture, the widest of them a hero's
 * panel, and a pale or muddy picture's dominant colour lays it grey: The Dragon Keeper's cream
 * cover reads as grey where its blue lettering is the colour it carries. One reading for every
 * surface, so an item wears one colour on its hero, its card below and the dialog either opens.
 */
const extractColourFromImg = async (img: HTMLImageElement, key: string): Promise<Colour | undefined> => {
  try {
    for (let attempt = 1; attempt <= READ_ATTEMPTS; attempt++) {
      // `load` fires when the bytes have arrived, which is not when the pixels exist. Safari
      // decodes lazily and discards the decoded frame of an image it is not currently painting,
      // and drawing an image in that state to a canvas silently writes transparent pixels.
      // `decode()` resolves only once there is a frame ready to draw; it also subsumes waiting
      // for load, so an image that has not arrived yet is handled by the same await.
      await img.decode().catch(() => {});

      const pixels = readPixels(img);
      if (!pixels || !hasPixels(pixels)) continue;
      const vivid = vividColour(pixels);
      if (vivid) return (map[key] = vivid);

      const fallback = dominantColour(pixels);
      if (!fallback) continue;
      if (isUsableColour(fallback)) return (map[key] = fallback);

      const simple = averageColour(pixels);
      if (simple && isUsableColour(simple)) return (map[key] = simple);
      return (map[key] = fallback);
    }

    // Deliberately not cached and not applied: a card left with no colour keeps the theme's own
    // background, and the next mount of the same banner gets to try again once it has decoded.
    return undefined;
  } catch (err) {
    console.error("Failed to extract color from image:", key, err);
    return undefined;
  }
};

/**
 * The side a picture is scaled to before its pixels are read for its vivid colour: ten thousand
 * pixels answer which hue a picture holds, where reading a 1920px banner whole is two million.
 * Fewer and the answer turns on how the canvas filters its downscale — at 64px The Dragon Keeper's
 * blue lettering comes to 2% of the cover on one filter and under it on another — where at 128 it
 * reads blue on every one.
 */
const VIVID_SAMPLE_SIDE = 128;

/**
 * One lazily created software-backed scratch canvas shared across all reads so scrolling through
 * cards never allocates hundreds of `<canvas>` elements or triggers GPU readbacks.
 */
let scratchCanvas: HTMLCanvasElement | undefined;
let scratchContext: CanvasRenderingContext2D | null | undefined;

const readPixels = (img: HTMLImageElement): Uint8ClampedArray | undefined => {
  const scale = Math.min(1, VIVID_SAMPLE_SIDE / Math.max(img.naturalWidth, img.naturalHeight, 1));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  if (!scratchCanvas) {
    scratchCanvas = document.createElement("canvas");
    scratchContext = scratchCanvas.getContext("2d", { willReadFrequently: true });
  }
  if (!scratchContext) return undefined;
  if (scratchCanvas.width !== width) scratchCanvas.width = width;
  if (scratchCanvas.height !== height) scratchCanvas.height = height;
  scratchContext.clearRect(0, 0, width, height);
  try {
    scratchContext.drawImage(img, 0, 0, width, height);
    return scratchContext.getImageData(0, 0, width, height).data;
  } catch (err) {
    // Drawing a tainted image permanently flips the canvas's origin-clean flag; drop the shared
    // canvas so subsequent clean images are not rejected with SecurityError.
    scratchCanvas = undefined;
    scratchContext = undefined;
    throw err;
  }
};

/** Whether a canvas read wrote anything: `drawImage` on an undecoded frame writes transparency. */
const hasPixels = (pixels: ArrayLike<number>) => {
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 0) return true;
  return false;
};

/** Hues in 15° steps: wide enough to gather a picture's reds as one, narrow enough to keep red from orange. */
const HUE_BUCKETS = 24;

/** A pixel greyer than this (max − min of its channels, of 255) is ground, not colour. */
const MIN_CHROMA = 48;

/**
 * The least share of a picture's pixels a hue has to cover to colour its hero: under it, a few
 * vivid pixels — a logo's dot, an eye — would paint a panel in a colour the picture barely holds.
 */
const MIN_COVERAGE = 0.02;

/** A pixel's hue in degrees, from the channel that is largest and the spread between them. */
const hueOf = (red: number, green: number, blue: number, max: number, chroma: number) => {
  const sector =
    max === red ? (green - blue) / chroma : max === green ? (blue - red) / chroma + 2 : (red - green) / chroma + 4;
  return (sector * 60 + 360) % 360;
};

const toHex = (channel: number) => Math.round(channel).toString(16).padStart(2, "0");

const rgbToHex = (r: number, g: number, b: number): Colour => `#${toHex(r)}${toHex(g)}${toHex(b)}` as Colour;

/**
 * Dominant colour over already-read RGBA pixels (quantised in 24-step buckets, ignoring near-white
 * and near-black pixels), used when a picture holds no vivid hue (monochrome/greyscale artwork).
 */
const dominantColour = (pixels: ArrayLike<number>): Colour | undefined => {
  const buckets = new Map<number, [r: number, g: number, b: number, count: number]>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    if (alpha === 0) continue;
    const red = pixels[i];
    const green = pixels[i + 1];
    const blue = pixels[i + 2];
    if ((red >= 250 && green >= 250 && blue >= 250) || (red <= 5 && green <= 5 && blue <= 5)) continue;

    const key =
      ((Math.round(red / 24) & 0xf) << 8) | ((Math.round(green / 24) & 0xf) << 4) | (Math.round(blue / 24) & 0xf);
    const entry = buckets.get(key);
    if (entry) {
      entry[0] += red * alpha;
      entry[1] += green * alpha;
      entry[2] += blue * alpha;
      entry[3] += alpha;
    } else {
      buckets.set(key, [red * alpha, green * alpha, blue * alpha, alpha]);
    }
  }

  let best: [number, number, number, number] | undefined;
  for (const entry of buckets.values()) {
    if (!best || entry[3] > best[3]) best = entry;
  }
  return best ? rgbToHex(best[0] / best[3], best[1] / best[3], best[2] / best[3]) : undefined;
};

/** Simple alpha-weighted average over already-read RGBA pixels. */
const averageColour = (pixels: ArrayLike<number>): Colour | undefined => {
  let r = 0;
  let g = 0;
  let b = 0;
  let totalAlpha = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    if (alpha === 0) continue;
    r += pixels[i] * alpha;
    g += pixels[i + 1] * alpha;
    b += pixels[i + 2] * alpha;
    totalAlpha += alpha;
  }
  return totalAlpha > 0 ? rgbToHex(r / totalAlpha, g / totalAlpha, b / totalAlpha) : undefined;
};

/**
 * The most vivid colour a picture holds a real share of, from its RGBA pixels: the hue whose
 * pixels add up to the most saturation, each pixel counting by how saturated it is, averaged over
 * those pixels. A large field of one strong colour wins over a speck of a stronger one, and a
 * strong colour over a larger pale one. Grey, near-white and near-black pixels count for nothing,
 * so the colour lands inside the band text can be set on (`isUsableColour`); `undefined` where no
 * hue covers `MIN_COVERAGE` of the picture.
 */
export const vividColour = (pixels: ArrayLike<number>): Colour | undefined => {
  const weight = new Float64Array(HUE_BUCKETS);
  const count = new Uint32Array(HUE_BUCKETS);
  const sumR = new Float64Array(HUE_BUCKETS);
  const sumG = new Float64Array(HUE_BUCKETS);
  const sumB = new Float64Array(HUE_BUCKETS);
  let opaque = 0;

  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    if (alpha < 128) continue;
    opaque++;
    const red = pixels[i];
    const green = pixels[i + 1];
    const blue = pixels[i + 2];
    const max = red >= green ? (red >= blue ? red : blue) : green >= blue ? green : blue;
    const min = red <= green ? (red <= blue ? red : blue) : green <= blue ? green : blue;
    const chroma = max - min;
    const lightness = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    if (chroma < MIN_CHROMA || lightness < 30 || lightness >= 230) continue;

    const bucket = Math.floor(hueOf(red, green, blue, max, chroma) / (360 / HUE_BUCKETS)) % HUE_BUCKETS;
    weight[bucket] += chroma;
    count[bucket]++;
    sumR[bucket] += red * chroma;
    sumG[bucket] += green * chroma;
    sumB[bucket] += blue * chroma;
  }

  let best = 0;
  for (let b = 1; b < HUE_BUCKETS; b++) {
    if (weight[b] > weight[best]) best = b;
  }
  if (weight[best] === 0 || count[best] < opaque * MIN_COVERAGE) return undefined;

  const w = weight[best];
  const colour = rgbToHex(sumR[best] / w, sumG[best] / w, sumB[best] / w);
  return isUsableColour(colour) ? colour : undefined;
};
