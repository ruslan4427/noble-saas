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

// Prod bug 2026-12-26: the cut card was saved as a .json file next to the draft, but the private ai-drafts
// bucket only accepts image/jpeg, so that upload failed silently and every attach ended in "not_found".
// The card now travels inside the draft JPEG as a COM segment. stripJpegMetadata (used before anything is
// stored in ai-looks or sent on) removes it again.
const CARD_TAG = 'noble-cut:'

/** Draft JPEG with a COM segment carrying `text` right after SOI. null if not a JPEG or the text is too long. */
export function withComment(b: Buffer, text: string): Buffer | null {
  if (!isJpeg(b)) return null
  const payload = Buffer.from(CARD_TAG + text, 'utf8')
  if (payload.length > 65_533) return null
  const head = Buffer.alloc(4)
  head[0] = 0xff; head[1] = 0xfe; head.writeUInt16BE(payload.length + 2, 2)
  return Buffer.concat([b.subarray(0, 2), head, payload, b.subarray(2)])
}

/** The text of our COM segment, or null. Only looks at segments before the image data. */
export function readComment(b: Buffer): string | null {
  if (!isJpeg(b)) return null
  let i = 2
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null
    const marker = b[i + 1]
    if (marker === 0xff) { i++; continue }
    if (marker === 0xda || marker === 0xd9) return null
    const len = b.readUInt16BE(i + 2)
    if (len < 2 || i + 2 + len > b.length) return null
    if (marker === 0xfe) {
      const t = b.subarray(i + 4, i + 2 + len).toString('utf8')
      if (t.startsWith(CARD_TAG)) return t.slice(CARD_TAG.length)
    }
    i += 2 + len
  }
  return null
}
