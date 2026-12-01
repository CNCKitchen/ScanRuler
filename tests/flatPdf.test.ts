// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { zlibSync } from 'fflate'
import { isPdf, pdfScan } from '../src/core/flat/pdf'

// PDFs built by hand, object by object. The reader finds objects by scanning
// for them, so no cross-reference table is written unless a case is about one.

type Part = string | Uint8Array
type Obj = string | { dict: string; data: Uint8Array }

const bytesOf = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))

function concat(parts: Part[]): Uint8Array {
  const arrays = parts.map((p) => (typeof p === 'string' ? bytesOf(p) : p))
  const out = new Uint8Array(arrays.reduce((n, a) => n + a.length, 0))
  let o = 0
  for (const a of arrays) {
    out.set(a, o)
    o += a.length
  }
  return out
}

function objects(objs: Record<number, Obj>): Part[] {
  return Object.entries(objs).flatMap(([num, o]) =>
    typeof o === 'string'
      ? [`${num} 0 obj\n${o}\nendobj\n`]
      : [`${num} 0 obj\n<< ${o.dict} /Length ${o.data.length} >>\nstream\n`, o.data, '\nendstream\nendobj\n'],
  )
}

function pdf(objs: Record<number, Obj>, trailer = '<< /Root 1 0 R >>'): Uint8Array {
  return concat(['%PDF-1.7\n%\xe2\xe3\xcf\xd3\n', ...objects(objs), `trailer\n${trailer}\n%%EOF\n`])
}

/** A stand-in for a JPEG: the reader hands its bytes on without decoding. */
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0x65, 0x6e, 0x64, 0xff, 0xd9])

const content = (ops: string) => ({ dict: '', data: bytesOf(ops) })

/** A one-page PDF drawing a 1440 × 860 JPEG with `ops`, on a page `page`
 *  adds to. */
function scanPdf(ops: string, page = '', image = '/Width 1440 /Height 860 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode'): Uint8Array {
  return pdf({
    1: '<< /Type /Catalog /Pages 2 0 R >>',
    2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    3: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im1 5 0 R >> >> /Contents 4 0 R ${page} >>`,
    4: content(ops),
    5: { dict: `/Type /XObject /Subtype /Image ${image}`, data: JPEG },
  })
}

describe('a scan saved as PDF', () => {
  it('is known by its header', () => {
    expect(isPdf(scanPdf('/Im1 Do'))).toBe(true)
    expect(isPdf(concat(['junk before\n', scanPdf('/Im1 Do')]))).toBe(true)
    expect(isPdf(JPEG)).toBe(false)
  })

  it('takes its scale from the size the scan is drawn at', () => {
    // 1440 px over 4.8 in, 860 over 2.8667 in: 300 dpi.
    const s = pdfScan('scan.pdf', scanPdf('q 345.6 0 0 206.4 0 0 cm /Im1 Do Q'))
    expect(s.pixels).toEqual({ kind: 'jpeg', bytes: JPEG })
    expect([s.width, s.height]).toEqual([1440, 860])
    expect(s.pxPerMm.x * 25.4).toBeCloseTo(300, 9)
    expect(s.pxPerMm.y * 25.4).toBeCloseTo(300, 9)
    expect(s.turn).toBeNull()
    expect(s.pages).toBe(1)
  })

  it('keeps X and Y apart', () => {
    const s = pdfScan('scan.pdf', scanPdf('q 345.6 0 0 103.2 10 20 cm /Im1 Do Q'))
    expect(s.pxPerMm.x * 25.4).toBeCloseTo(300, 9)
    expect(s.pxPerMm.y * 25.4).toBeCloseTo(600, 9)
  })

  it('follows nested transforms, and the page’s UserUnit', () => {
    // Half of 691.2 is 345.6; a UserUnit of 2 doubles it back.
    const s = pdfScan('scan.pdf', scanPdf('q 0.5 0 0 0.5 0 0 cm q 691.2 0 0 412.8 0 0 cm /Im1 Do Q Q', '/UserUnit 2'))
    expect(s.pxPerMm.x * 25.4).toBeCloseTo(150, 9)
    expect(s.pxPerMm.y * 25.4).toBeCloseTo(150, 9)
  })

  it('stands the scan up as the page shows it', () => {
    // Drawn upright, on a page shown turned a quarter clockwise: stored
    // pixel (x, y) lands at (H − y, x).
    const s = pdfScan('scan.pdf', scanPdf('q 345.6 0 0 103.2 0 0 cm /Im1 Do Q', '/Rotate 90'))
    expect(s.turn).toEqual({ matrix: [0, 1, -1, 0, 860, 0], width: 860, height: 1440 })
    // The shown x runs along the stored y, at its 600 dpi.
    expect(s.pxPerMm.x * 25.4).toBeCloseTo(600, 9)
    expect(s.pxPerMm.y * 25.4).toBeCloseTo(300, 9)
  })

  it('turns a scan drawn turned', () => {
    // Drawn a quarter anticlockwise: u up the page, v to the left.
    const s = pdfScan('scan.pdf', scanPdf('q 0 345.6 -206.4 0 206.4 0 cm /Im1 Do Q'))
    const [a, b, c, d, e, f] = s.turn!.matrix
    const at = (x: number, y: number) => [a * x + c * y + e, b * x + d * y + f]
    // The stored top-left corner sits at the shown bottom-left, the top
    // right at the top-left.
    expect(at(0, 0)).toEqual([0, 1440])
    expect(at(1440, 0)).toEqual([0, 0])
    expect(at(1440, 860)).toEqual([860, 0])
    expect([s.turn!.width, s.turn!.height]).toEqual([860, 1440])
  })

  it('mirrors one drawn mirrored', () => {
    const s = pdfScan('scan.pdf', scanPdf('q -345.6 0 0 206.4 345.6 0 cm /Im1 Do Q'))
    expect(s.turn).toEqual({ matrix: [-1, 0, 0, 1, 1440, 0], width: 1440, height: 860 })
  })

  it('leaves one drawn at an angle as stored', () => {
    const r = (5 * Math.PI) / 180
    const ops = `q ${345.6 * Math.cos(r)} ${345.6 * Math.sin(r)} ${-206.4 * Math.sin(r)} ${206.4 * Math.cos(r)} 0 0 cm /Im1 Do Q`
    const s = pdfScan('scan.pdf', scanPdf(ops))
    expect(s.turn).toBeNull()
    expect(s.pxPerMm.x * 25.4).toBeCloseTo(300, 6)
  })

  it('finds the scan inside a form XObject', () => {
    const bytes = pdf({
      1: '<< /Type /Catalog /Pages 2 0 R >>',
      2: '<< /Type /Pages /Kids [3 0 R] /Count 1 /Resources << /XObject << /Fm1 6 0 R >> >> >>',
      3: '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents [4 0 R 7 0 R] >>',
      4: content('q 2 0 0 2 0 0 cm'),
      7: content('/Fm1 Do Q'),
      5: { dict: '/Type /XObject /Subtype /Image /Width 1440 /Height 860 /Filter /DCTDecode', data: JPEG },
      6: { dict: '/Type /XObject /Subtype /Form /BBox [0 0 612 792] /Matrix [0.5 0 0 0.5 0 0] /Resources << /XObject << /Im9 5 0 R >> >>', data: bytesOf('q 345.6 0 0 206.4 0 0 cm /Im9 Do Q') },
    })
    // The page's doubling and the form's halving cancel.
    expect(pdfScan('scan.pdf', bytes).pxPerMm.x * 25.4).toBeCloseTo(300, 9)
  })

  it('takes the largest image, and no mask', () => {
    const bytes = pdf({
      1: '<< /Type /Catalog /Pages 2 0 R >>',
      2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      3: '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Logo 6 0 R /Scan 5 0 R /Mask 7 0 R >> >> /Contents 4 0 R >>',
      4: content('q 72 0 0 72 0 0 cm /Logo Do Q q 345.6 0 0 206.4 0 0 cm /Scan Do Q q 612 0 0 792 0 0 cm /Mask Do Q'),
      5: { dict: '/Subtype /Image /Width 1440 /Height 860 /Filter /DCTDecode', data: JPEG },
      6: { dict: '/Subtype /Image /Width 100 /Height 100 /Filter /DCTDecode', data: JPEG },
      7: { dict: '/Subtype /Image /Width 5000 /Height 5000 /ImageMask true /Filter /CCITTFaxDecode', data: JPEG },
    })
    const s = pdfScan('scan.pdf', bytes)
    expect([s.width, s.height]).toEqual([1440, 860])
  })

  it('steps over an inline image', () => {
    const ops = concat(['q BI /W 4 /H 1 /CS /G /BPC 8 ID ', Uint8Array.from([0x51, 0x20, 0x29, 0x28]), ' EI Q q 345.6 0 0 206.4 0 0 cm /Im1 Do Q'])
    const bytes = pdf({
      1: '<< /Type /Catalog /Pages 2 0 R >>',
      2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      3: '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Im1 5 0 R >> >> /Contents 4 0 R >>',
      4: { dict: '', data: ops },
      5: { dict: '/Subtype /Image /Width 1440 /Height 860 /Filter /DCTDecode', data: JPEG },
    })
    expect(pdfScan('scan.pdf', bytes).pxPerMm.x * 25.4).toBeCloseTo(300, 9)
  })

  it('reads the first of several pages, and counts them', () => {
    const bytes = pdf({
      1: '<< /Type /Catalog /Pages 2 0 R >>',
      2: '<< /Type /Pages /Kids [8 0 R 9 0 R] /Count 3 >>',
      8: '<< /Type /Pages /Parent 2 0 R /Kids [3 0 R 10 0 R] /Count 2 /Resources << /XObject << /Im1 5 0 R >> >> >>',
      3: '<< /Type /Page /Parent 8 0 R /Contents 4 0 R >>',
      10: '<< /Type /Page /Parent 8 0 R /Contents 11 0 R >>',
      9: '<< /Type /Page /Parent 2 0 R /Contents 11 0 R >>',
      4: content('q 345.6 0 0 206.4 0 0 cm /Im1 Do Q'),
      11: content('q 691.2 0 0 412.8 0 0 cm /Im1 Do Q'),
      5: { dict: '/Subtype /Image /Width 1440 /Height 860 /Filter /DCTDecode', data: JPEG },
    })
    const s = pdfScan('scan.pdf', bytes)
    expect(s.pages).toBe(3)
    expect(s.pxPerMm.x * 25.4).toBeCloseTo(300, 9)
  })

  it('reads objects packed into an object stream, and a Length by reference', () => {
    const packed = '<< /Type /Catalog /Pages 2 0 R >> << /Type /Pages /Kids [3 0 R] /Count 1 >> << /Type /Page /Parent 2 0 R /Resources << /XObject << /Im1 5 0 R >> >> /Contents 4 0 R >>'
    const offsets = [0, packed.indexOf('<< /Type /Pages'), packed.indexOf('<< /Type /Page /Parent')]
    const header = `1 ${offsets[0]} 2 ${offsets[1]} 3 ${offsets[2]} `
    const body = zlibSync(bytesOf(header + packed))
    const bytes = concat([
      '%PDF-1.5\n',
      ...objects({
        20: { dict: `/Type /ObjStm /N 3 /First ${header.length} /Filter /FlateDecode`, data: body },
        4: content('q 345.6 0 0 206.4 0 0 cm /Im1 Do Q'),
      }),
      '5 0 obj\n<< /Subtype /Image /Width 1440 /Height 860 /Filter /DCTDecode /Length 6 0 R >>\nstream\n',
      JPEG,
      '\nendstream\nendobj\n6 0 obj\n12\nendobj\n',
      // A cross-reference stream in place of a trailer names the catalog.
      ...objects({ 30: { dict: '/Type /XRef /Root 1 0 R /Size 31 /W [1 2 1]', data: new Uint8Array(4) } }),
      'startxref\n0\n%%EOF\n',
    ])
    const s = pdfScan('scan.pdf', bytes)
    expect(s.pixels).toEqual({ kind: 'jpeg', bytes: JPEG })
    expect(s.pxPerMm.x * 25.4).toBeCloseTo(300, 9)
  })

  it('takes an object’s latest version, from an incremental update', () => {
    const first = scanPdf('q 345.6 0 0 206.4 0 0 cm /Im1 Do Q')
    const bytes = concat([first, ...objects({ 4: content('q 172.8 0 0 103.2 0 0 cm /Im1 Do Q') }), 'trailer\n<< /Root 1 0 R >>\n%%EOF\n'])
    expect(pdfScan('scan.pdf', bytes).pxPerMm.x * 25.4).toBeCloseTo(600, 9)
  })
})

describe('samples unpacked from a PDF', () => {
  function flatePdf(image: string, samples: Uint8Array, extra: Record<number, Obj> = {}): Uint8Array {
    return pdf({
      1: '<< /Type /Catalog /Pages 2 0 R >>',
      2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      3: '<< /Type /Page /Parent 2 0 R /Resources << /XObject << /Im1 5 0 R >> /ColorSpace << /CS0 [/ICCBased 7 0 R] >> >> /Contents 4 0 R >>',
      4: content('q 72 0 0 72 0 0 cm /Im1 Do Q'),
      5: { dict: `/Subtype /Image ${image} /Filter /FlateDecode`, data: zlibSync(samples) },
      7: { dict: '/N 3', data: new Uint8Array(4) },
      ...extra,
    })
  }
  const rgbaOf = (bytes: Uint8Array) => {
    const s = pdfScan('scan.pdf', bytes)
    if (s.pixels.kind !== 'rgba') throw new Error('not unpacked')
    return Array.from(s.pixels.data)
  }

  it('reads 8-bit RGB through a PNG predictor', () => {
    // Two rows of two pixels: row 0 Sub-filtered, row 1 Up-filtered.
    const rows = Uint8Array.from([1, 10, 20, 30, 5, 5, 5, 2, 1, 1, 1, 2, 2, 2])
    const data = rgbaOf(flatePdf('/Width 2 /Height 2 /ColorSpace /DeviceRGB /BitsPerComponent 8 /DecodeParms << /Predictor 15 /Colors 3 /Columns 2 >>', rows))
    expect(data).toEqual([10, 20, 30, 255, 15, 25, 35, 255, 11, 21, 31, 255, 17, 27, 37, 255])
  })

  it('reads a colour space the page names, as ICC with three components', () => {
    const data = rgbaOf(flatePdf('/Width 1 /Height 1 /ColorSpace /CS0 /BitsPerComponent 8', Uint8Array.from([1, 2, 3])))
    expect(data).toEqual([1, 2, 3, 255])
  })

  it('reads 1-bit grey, inverted by Decode', () => {
    // 10 px a row, two bytes each: 1010000011 → after [1 0], 0101111100.
    const data = rgbaOf(flatePdf('/Width 10 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 1 /Decode [1 0]', Uint8Array.from([0b10100000, 0b11000000])))
    expect(data.filter((_, i) => i % 4 === 0)).toEqual([0, 255, 0, 255, 255, 255, 255, 255, 0, 0])
  })

  it('reads a palette', () => {
    const data = rgbaOf(
      flatePdf('/Width 3 /Height 1 /ColorSpace [/Indexed /DeviceRGB 1 <FF000000FF00>] /BitsPerComponent 4', Uint8Array.from([0x01, 0x00])),
    )
    expect(data).toEqual([255, 0, 0, 255, 0, 255, 0, 255, 255, 0, 0, 255])
  })

  it('reads CMYK', () => {
    expect(rgbaOf(flatePdf('/Width 1 /Height 1 /ColorSpace /DeviceCMYK /BitsPerComponent 8', Uint8Array.from([0, 255, 255, 0])))).toEqual([255, 0, 0, 255])
  })
})

describe('a PDF with no scan to read', () => {
  it('is refused when it holds only lines and text', () => {
    expect(() => pdfScan('drawing.pdf', scanPdf('0 0 m 100 100 l S BT /F1 12 Tf (hi) Tj ET'))).toThrow(/drawing\.pdf has no scanned image on its first page/)
  })

  it('is refused when encrypted', () => {
    const bytes = concat([scanPdf('/Im1 Do'), 'trailer\n<< /Root 1 0 R /Encrypt 9 0 R >>\n%%EOF\n'])
    expect(() => pdfScan('locked.pdf', bytes)).toThrow(/locked\.pdf is encrypted/)
  })

  it('is refused when the scan is black and white or JPEG 2000', () => {
    expect(() => pdfScan('bw.pdf', scanPdf('q 72 0 0 72 0 0 cm /Im1 Do Q', '', '/Width 8 /Height 8 /BitsPerComponent 1 /Filter /CCITTFaxDecode'))).toThrow(/black and white \(CCITTFax\)/)
    expect(() => pdfScan('bw.pdf', scanPdf('q 72 0 0 72 0 0 cm /Im1 Do Q', '', '/Width 8 /Height 8 /Filter [/FlateDecode /JBIG2Decode]'))).toThrow()
    expect(() => pdfScan('j2k.pdf', scanPdf('q 72 0 0 72 0 0 cm /Im1 Do Q', '', '/Width 8 /Height 8 /Filter /JPXDecode'))).toThrow(/JPEG 2000/)
  })

  it('is refused when it declares more pixels than can be decoded', () => {
    expect(() => pdfScan('huge.pdf', scanPdf('q 72 0 0 72 0 0 cm /Im1 Do Q', '', '/Width 100000 /Height 100000 /Filter /DCTDecode'))).toThrow(/too large to open/)
  })

  it('is refused when it is no PDF at all', () => {
    expect(() => pdfScan('broken.pdf', bytesOf('%PDF-1.4\nnothing here'))).toThrow(/broken\.pdf could not be read as a PDF/)
  })
})
