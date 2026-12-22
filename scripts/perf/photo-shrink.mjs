// Test 9: member photo shrink in the browser. Makes a 4032x3024 JPEG of about
// 4 MB (like a phone camera photo), runs the website's own photoFromFile()
// (src/lib/photo.ts, loaded from the Vite dev server) and reports the time and
// the size of the photo that would be uploaded.
//   npm run dev (sample data), then: [CPU_SLOWDOWN=4] node photo-shrink.mjs http://localhost:5173
import { launch } from './cdp.mjs'
import { line, stats } from './stats.mjs'

const site = process.argv[2] ?? 'http://localhost:5173'
const page = await launch({ port: 9741 })
await page.go(site)
if (process.env.CPU_SLOWDOWN) await page.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU_SLOWDOWN) })
const r = await page.eval(`(async () => {
  const { photoFromFile } = await import('/src/lib/photo.ts')
  // A busy picture compresses badly, like a real photo: aim for about 4 MB.
  const c = document.createElement('canvas'); c.width = 4032; c.height = 3024
  const x = c.getContext('2d')
  const g = x.createLinearGradient(0, 0, 4032, 3024); g.addColorStop(0, '#a44'); g.addColorStop(1, '#46a')
  x.fillStyle = g; x.fillRect(0, 0, 4032, 3024)
  for (let i = 0; i < 60000; i++) { x.fillStyle = 'hsl(' + (i * 37 % 360) + ',60%,' + (30 + i % 40) + '%)'; x.fillRect(Math.random() * 4032, Math.random() * 3024, 4 + i % 20, 4 + i % 13) }
  let quality = 0.92, blob
  for (;;) { blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', quality)); if (blob.size <= 4.4e6 || quality < 0.5) break; quality -= 0.06 }
  const file = new File([blob], 'IMG_4032.JPG', { type: 'image/jpeg' })
  const runs = []
  let out = 0
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now()
    const pic = await photoFromFile(file)
    runs.push(performance.now() - t0)
    out = Math.round((pic.url.length - pic.url.indexOf(',') - 1) * 3 / 4)
  }
  return { input: file.size, runs, out }
})()`)
console.log(`Input photo: ${(r.input / 1e6).toFixed(2)} MB, 4032x3024 JPEG`)
console.log(line(`Shrink time (CPU slowdown ${process.env.CPU_SLOWDOWN ?? 1}x)`, stats(r.runs)))
console.log(`Upload size: ${Math.round(r.out / 1024)} KB (target in photo.ts: 80 KB, 400 px)`)
await page.close()
