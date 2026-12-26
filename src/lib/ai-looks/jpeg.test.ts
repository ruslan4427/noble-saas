import { describe, expect, it } from 'vitest'
import { isJpeg, stripJpegMetadata } from './jpeg'

const seg = (marker: number, payload: number[]) => [0xff, marker, 0, payload.length + 2, ...payload]
// SOI, APP1 "Exif" with fake GPS bytes, COM, DQT, SOS + scan, EOI
const jpeg = Buffer.from([0xff, 0xd8,
  ...seg(0xe1, [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x47, 0x50, 0x53]),
  ...seg(0xfe, [0x68, 0x69]),
  ...seg(0xdb, [0x00, 0x01, 0x02]),
  0xff, 0xda, 0x00, 0x04, 0x01, 0x02, 0x11, 0x22, 0x33, 0xff, 0xd9])

describe('stripJpegMetadata', () => {
  it('drops APPn and COM segments, keeps image data', () => {
    const out = stripJpegMetadata(jpeg)!
    expect(isJpeg(out)).toBe(true)
    expect(out.includes(Buffer.from('Exif'))).toBe(false)
    expect(out.includes(Buffer.from('GPS'))).toBe(false)
    expect(out.includes(Buffer.from([0xff, 0xdb]))).toBe(true)
    expect(out.subarray(-2)).toEqual(Buffer.from([0xff, 0xd9]))
  })
  it('rejects non-JPEG and broken input', () => {
    expect(stripJpegMetadata(Buffer.from('not a jpeg'))).toBeNull()
    expect(stripJpegMetadata(Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x40]))).toBeNull()
  })
})

describe('cut card inside the draft JPEG', () => {
  it('round-trips and is removed by stripJpegMetadata', async () => {
    const { withComment, readComment, stripJpegMetadata } = await import('./jpeg')
    const j = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x03, 0x01, 0xff, 0xda, 0x00, 0x02, 0x07, 0xff, 0xd9])
    const tagged = withComment(j, '{"a":"ü"}')!
    expect(readComment(tagged)).toBe('{"a":"ü"}')
    expect(readComment(j)).toBeNull()
    expect(readComment(stripJpegMetadata(tagged)!)).toBeNull()
    expect(withComment(Buffer.from('png'), 'x')).toBeNull()
  })
})
