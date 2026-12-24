import type { PaymentMethod } from '../types'

// SAMPLE DATA ONLY: a drawn receipt picture (SVG) for GCash/Maya payments, so
// the "Picture" button can be tried without a phone. Plain shapes and text,
// marked SAMPLE; it does not copy any e-wallet's look.
export function sampleReceipt(p: {
  amountCentavos: number
  method: PaymentMethod
  reference: string
  at: string
}): string {
  const wallet = p.method === 'maya' ? 'Maya' : 'GCash'
  const amount = `PHP ${(p.amountCentavos / 100).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
  const when = new Date(p.at).toLocaleString('en-PH', {
    timeZone: 'Asia/Manila',
    dateStyle: 'medium',
    timeStyle: 'short',
  })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900">
<rect width="600" height="900" fill="#f4f5f7"/>
<rect x="40" y="40" width="520" height="820" rx="24" fill="#ffffff" stroke="#d0d5dd" stroke-width="2"/>
<circle cx="300" cy="150" r="48" fill="#12b76a"/>
<path d="M276 150 l16 16 l32 -34" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
<text x="300" y="250" font-family="Arial, sans-serif" font-size="30" font-weight="700" text-anchor="middle" fill="#101828">Payment sent (${wallet})</text>
<text x="300" y="330" font-family="Arial, sans-serif" font-size="56" font-weight="700" text-anchor="middle" fill="#101828">${amount}</text>
<line x1="80" y1="390" x2="520" y2="390" stroke="#e4e7ec" stroke-width="2"/>
<text x="80" y="450" font-family="Arial, sans-serif" font-size="24" fill="#667085">To</text>
<text x="520" y="450" font-family="Arial, sans-serif" font-size="24" text-anchor="end" fill="#101828">Sample Gym</text>
<text x="80" y="510" font-family="Arial, sans-serif" font-size="24" fill="#667085">Date</text>
<text x="520" y="510" font-family="Arial, sans-serif" font-size="24" text-anchor="end" fill="#101828">${when}</text>
<text x="80" y="570" font-family="Arial, sans-serif" font-size="24" fill="#667085">Ref. no.</text>
<text x="520" y="570" font-family="Arial, sans-serif" font-size="24" text-anchor="end" fill="#101828">${p.reference}</text>
<text x="300" y="760" font-family="Arial, sans-serif" font-size="64" font-weight="700" text-anchor="middle" fill="#d0d5dd" transform="rotate(-20 300 760)">SAMPLE</text>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
