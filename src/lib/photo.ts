// Turns a picture from the phone (camera, photo library, screenshot) into a
// small JPEG or PNG before upload. Storage only accepts JPEG and PNG, so
// HEIC (the iPhone default) is converted here too.
//
// Reading the picture: first createImageBitmap ("standard method"). If the
// browser cannot (older iPhones, some formats), an <img> element reads it
// ("fallback method"). Both apply the photo's rotation. When both fail, a
// PictureError says why, in plain words plus a "Reason:" line for testing.

export type ReadMethod = 'standard' | 'fallback'

// The result for the screen: the picture, and how it was read.
export interface Picture {
  url: string // data: URL, JPEG or PNG
  method: ReadMethod
}

export class PictureError extends Error {
  reason: string
  constructor(message: string, reason: string) {
    super(message)
    this.reason = reason
  }
}

// Storage limits (bytes), the same as the buckets in the migrations.
const BUCKET_LIMIT = {
  memberPhoto: 200 * 1024,
  qr: 1024 * 1024,
  receipt: 2 * 1024 * 1024,
  memberReceipt: 500 * 1024,
  support: 2 * 1024 * 1024,
  logo: 2 * 1024 * 1024,
}

// For file inputs: every image, and HEIC by name (some phones give HEIC no type).
export const IMAGE_ACCEPT = 'image/*,.heic,.heif'

export function isHeic(file: File): boolean {
  return /image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)
}

// Is this file a picture we can try? (HEIC files may have an empty type.)
export function looksLikePicture(file: File): boolean {
  return file.type.startsWith('image/') || isHeic(file)
}

function short(problem: unknown): string {
  const text = problem instanceof Error ? `${problem.name}: ${problem.message}` : String(problem)
  return text.slice(0, 120)
}

interface Decoded {
  source: CanvasImageSource
  width: number
  height: number
  method: ReadMethod
  close: () => void
}

async function decode(file: File): Promise<Decoded> {
  const tried: string[] = []
  // 1. Standard method. 'from-image' keeps phone photos the right way up.
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    if (!bitmap.width || !bitmap.height) throw new Error('empty picture')
    return { source: bitmap, width: bitmap.width, height: bitmap.height, method: 'standard', close: () => bitmap.close() }
  } catch (problem) {
    tried.push(`standard method failed (${short(problem)})`)
  }
  // 2. Fallback method: an <img> element (it applies the rotation too).
  const link = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = link
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('empty picture')
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      method: 'fallback',
      close: () => URL.revokeObjectURL(link),
    }
  } catch (problem) {
    URL.revokeObjectURL(link)
    tried.push(`fallback method failed (${short(problem)})`)
  }
  const kind = `${file.type || 'no type'}, ${Math.round(file.size / 1024)} KB`
  if (isHeic(file)) {
    throw new PictureError(
      'This phone cannot open HEIC pictures. Take a screenshot of the picture and upload that, or take a new photo.',
      `this phone cannot open HEIC pictures (${kind}); ${tried.join('; ')}`,
    )
  }
  throw new PictureError(
    'That picture could not be read. Try another picture or a screenshot.',
    `${kind}; ${tried.join('; ')}`,
  )
}

function bytesOf(url: string): number {
  return Math.round((url.length - url.indexOf(',') - 1) * 0.75)
}

// Draws (part of) the picture on a canvas of the given size.
function draw(
  picture: Decoded | { source: CanvasImageSource; width: number; height: number },
  width: number,
  height: number,
  options: { white?: boolean; crop?: { x: number; y: number; side: number } } = {},
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const context = canvas.getContext('2d')
  if (!context) throw new PictureError('This phone could not prepare the picture.', 'no 2D canvas')
  if (options.white) {
    context.fillStyle = 'white' // transparent parts would look black in a JPEG
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  const c = options.crop
  if (c) context.drawImage(picture.source, c.x, c.y, c.side, c.side, 0, 0, canvas.width, canvas.height)
  else context.drawImage(picture.source, 0, 0, canvas.width, canvas.height)
  return canvas
}

// JPEG, lowering the quality until it fits.
function jpeg(canvas: HTMLCanvasElement, qualities: number[], target: number, limit: number): string {
  let url = ''
  for (const quality of qualities) {
    url = canvas.toDataURL('image/jpeg', quality)
    if (bytesOf(url) <= target) break
  }
  return checked(url, 'image/jpeg', limit)
}

// The result must be a real picture, small enough for storage.
function checked(url: string, type: string, limit: number): string {
  if (!url.startsWith(`data:${type}`) || bytesOf(url) < 100) {
    throw new PictureError(
      'The picture came out empty. Try a smaller picture or a screenshot.',
      `the phone made an empty ${type} (the picture may be too large for this phone's memory)`,
    )
  }
  const size = bytesOf(url)
  if (size > limit) {
    throw new PictureError(
      'The picture is still too large after making it smaller. Try a screenshot.',
      `${Math.round(size / 1024)} KB, the limit is ${Math.round(limit / 1024)} KB`,
    )
  }
  return url
}

// Scale so the long side is at most `max` pixels (never larger).
function fit(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: width * scale, height: height * scale }
}

async function withPicture(file: File, make: (picture: Decoded) => string): Promise<Picture> {
  const picture = await decode(file)
  try {
    return { url: make(picture), method: picture.method }
  } finally {
    picture.close()
  }
}

// ---------- Member photo: a 400 px square, about 30 to 80 KB ----------

const MEMBER_SIDE = 400
const MEMBER_TARGET = 80 * 1024

export function toMemberPhoto(source: CanvasImageSource, width: number, height: number): string {
  if (!width || !height) {
    throw new PictureError('The camera gave no picture. Wait a moment and try again.', 'camera picture is 0 × 0')
  }
  // Cut the largest centered square, then scale it down to 400 px.
  const crop = Math.min(width, height)
  const side = Math.min(MEMBER_SIDE, crop)
  const canvas = draw({ source, width, height }, side, side, {
    crop: { x: (width - crop) / 2, y: (height - crop) / 2, side: crop },
  })
  return jpeg(canvas, [0.85, 0.75, 0.65, 0.55, 0.45], MEMBER_TARGET, BUCKET_LIMIT.memberPhoto)
}

export function photoFromFile(file: File): Promise<Picture> {
  return withPicture(file, (p) => toMemberPhoto(p.source, p.width, p.height))
}

// ---------- GCash/Maya QR: sharp enough to scan, up to 900 px ----------

export function qrFromFile(file: File): Promise<Picture> {
  return withPicture(file, (p) => {
    const size = fit(p.width, p.height, 900)
    const canvas = draw(p, size.width, size.height, { white: true }) // transparent would scan badly
    const png = canvas.toDataURL('image/png')
    if (png.startsWith('data:image/png') && bytesOf(png) <= 500 * 1024) return checked(png, 'image/png', BUCKET_LIMIT.qr)
    return jpeg(canvas, [0.92, 0.85], BUCKET_LIMIT.qr, BUCKET_LIMIT.qr)
  })
}

// ---------- Receipt: readable, up to 1600 px, about 1 MB ----------

export function receiptFromFile(file: File): Promise<Picture> {
  return withPicture(file, (p) => {
    const size = fit(p.width, p.height, 1600)
    const canvas = draw(p, size.width, size.height, { white: true })
    return jpeg(canvas, [0.85, 0.75, 0.65, 0.55], 1024 * 1024, BUCKET_LIMIT.receipt)
  })
}

// ---------- Member's GCash/Maya receipt: the whole picture (no crop), up to
// 1280 px on the long side, about 120 KB, still readable ----------

export function toPaymentProof(source: CanvasImageSource, width: number, height: number): string {
  if (!width || !height) {
    throw new PictureError('The camera gave no picture. Wait a moment and try again.', 'camera picture is 0 × 0')
  }
  const size = fit(width, height, 1280)
  const canvas = draw({ source, width, height }, size.width, size.height, { white: true })
  return jpeg(canvas, [0.8, 0.7, 0.6, 0.5, 0.4], 120 * 1024, BUCKET_LIMIT.memberReceipt)
}

export function paymentProofFromFile(file: File): Promise<Picture> {
  return withPicture(file, (p) => toPaymentProof(p.source, p.width, p.height))
}

// ---------- Support photo: up to 1280 px, about 250 KB (decided 2026-12-14) ----------

export function supportPhotoFromFile(file: File): Promise<Picture> {
  return withPicture(file, (p) => {
    const size = fit(p.width, p.height, 1280)
    const canvas = draw(p, size.width, size.height, { white: true })
    return jpeg(canvas, [0.8, 0.7, 0.6, 0.5, 0.4], 250 * 1024, BUCKET_LIMIT.support)
  })
}

// ---------- Card logo: for printing, up to 2000 px, under 2 MB ----------
// A PNG stays PNG (it may have a transparent background) when it fits;
// everything else, HEIC included, becomes JPEG.

export function logoFromFile(file: File): Promise<Picture> {
  return withPicture(file, (p) => {
    const size = fit(p.width, p.height, 2000)
    if (file.type === 'image/png') {
      const png = draw(p, size.width, size.height).toDataURL('image/png')
      if (png.startsWith('data:image/png') && bytesOf(png) <= 1.5 * 1024 * 1024) {
        return checked(png, 'image/png', BUCKET_LIMIT.logo)
      }
    }
    const canvas = draw(p, size.width, size.height, { white: true })
    return jpeg(canvas, [0.9, 0.8, 0.7, 0.6], 1.5 * 1024 * 1024, BUCKET_LIMIT.logo)
  })
}

// ---------- For the screens ----------

// A picture problem for the screen: the plain sentence and the reason.
export interface PictureProblemText {
  message: string
  reason: string
}

export function pictureProblem(problem: unknown): PictureProblemText {
  if (problem instanceof PictureError) return { message: problem.message, reason: problem.reason }
  return { message: 'That picture could not be read. Try another picture or a screenshot.', reason: short(problem) }
}

// Shown after a picture was read with the fallback method (for testing on phones).
export function methodNote(method: ReadMethod | null | undefined): string | null {
  return method === 'fallback' ? 'Reason: read with the fallback method (this phone could not use the standard one).' : null
}
