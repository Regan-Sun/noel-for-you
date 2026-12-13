// Shared by the browser encoder and the HTTP service. Limits are per decoded JPEG.
export const MAX_IMAGES = 9;
export const MAX_BYTES = 300_000;
export const MAX_EDGE = 1920;
export const JPEG_PREFIX = 'data:image/jpeg;base64,';

// Preserve compressed pixels and coding tables. Drop APPn (EXIF, XMP, IPTC, etc.)
// and COM segments, including those between scans of a progressive JPEG.
export function cleanJPEG(bytes) {
  const invalid = () => { throw new Error('照片格式不正确，请重新选择'); };
  if (bytes.length > MAX_BYTES || bytes[0] !== 255 || bytes[1] !== 216) invalid();
  const out = new Uint8Array(bytes.length);
  out.set([255, 216]);
  let pos = 2, written = 2, frame = false, scan = false;
  const word = at => (bytes[at] << 8) | bytes[at + 1];
  while (pos < bytes.length) {
    const start = pos;
    if (bytes[pos++] !== 255) invalid();
    while (bytes[pos] === 255) pos++;
    const marker = bytes[pos++];
    if (marker === 0xd9) {
      if (!frame || !scan || pos !== bytes.length) invalid();
      out.set([255, 217], written);
      return out.slice(0, written + 2);
    }
    if (pos + 2 > bytes.length) invalid();
    const length = word(pos);
    if (length < 2 || pos + length > bytes.length) invalid();
    if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) {
      pos += length;
      continue;
    }
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (frame || length < 11 || length !== 8 + 3 * bytes[pos + 7]) invalid();
      const height = word(pos + 3), width = word(pos + 5);
      if (!width || !height || Math.max(width, height) > MAX_EDGE) invalid();
      frame = true;
    } else if (marker === 0xda) {
      if (!frame || length < 8 || length !== 6 + 2 * bytes[pos + 2]) invalid();
      scan = true;
    } else if (![0xdb, 0xc4, 0xdd].includes(marker)) invalid();
    pos += length;
    if (marker === 0xda) {
      const dataStart = pos;
      while (pos < bytes.length) {
        if (bytes[pos] !== 255) { pos++; continue; }
        const next = bytes[pos + 1];
        if (next !== 0 && !(next >= 0xd0 && next <= 0xd7)) break;
        pos += 2;
      }
      if (pos === dataStart) invalid();
    }
    out.set(bytes.subarray(start, pos), written);
    written += pos - start;
  }
  invalid();
}
