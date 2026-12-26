// Browser only: shared by the client consultant and the owner's "Our work" upload.
/** Resize to ≤1024px and re-encode as JPEG in the browser (drops EXIF, incl. location). */
export async function toJpeg(file: File, max = 1024, quality = 0.85): Promise<Blob> {
  if (file.size > 10 * 1024 * 1024) throw new Error('PHOTO_INVALID')
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('PHOTO_INVALID') })
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale)
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PHOTO_INVALID'))), 'image/jpeg', quality))
}
