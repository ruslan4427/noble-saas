// Spec 003 addendum A4 · the client's current photo is stored only when they share the look with
// the salon. Before storing we drop every JPEG metadata segment (EXIF/GPS, XMP, ICC, comments).
// The browser already re-encodes through a canvas (no EXIF); this is the server-side guarantee.

export function isJpeg(b: Buffer): boolean {
  return b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
}

/** Keeps SOI, the image segments (DQT, SOF, DHT, DRI, SOS + scan data) and EOI; drops APP0–APP15 and COM. */
export function stripJpegMetadata(b: Buffer): Buffer | null {
  if (!isJpeg(b)) return null
  const out: Buffer[] = [b.subarray(0, 2)]
  let i = 2
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null
    const marker = b[i + 1]
    if (marker === 0xff) { i++; continue }             // fill byte
    if (marker === 0xda) { out.push(b.subarray(i)); return Buffer.concat(out) } // SOS: rest is scan data + EOI
    if (marker === 0xd9) { out.push(b.subarray(i, i + 2)); return Buffer.concat(out) }
    const len = b.readUInt16BE(i + 2)
    if (len < 2 || i + 2 + len > b.length) return null
    const isApp = marker >= 0xe0 && marker <= 0xef
    if (!isApp && marker !== 0xfe) out.push(b.subarray(i, i + 2 + len))
    i += 2 + len
  }
  return null
}
