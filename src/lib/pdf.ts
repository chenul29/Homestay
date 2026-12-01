import * as pdfjs from 'pdfjs-dist'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { PDFPageProxy } from 'pdfjs-dist'
import type { ReservationDraft } from '../types'

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker

type PdfTextItems = Awaited<ReturnType<PDFPageProxy['getTextContent']>>['items']

function pageText(items: PdfTextItems) {
  const runs = items.flatMap((item) => {
    if (!('str' in item) || !item.str.trim()) return []
    return [{ text: item.str.trim(), x: item.transform[4], y: item.transform[5] }]
  }).sort((a, b) => b.y - a.y || a.x - b.x)
  const rows: { y: number; runs: typeof runs }[] = []

  for (const run of runs) {
    let row = rows.find((candidate) => Math.abs(candidate.y - run.y) < 3)
    if (!row) {
      row = { y: run.y, runs: [] }
      rows.push(row)
    }
    row.runs.push(run)
  }

  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) => row.runs.sort((a, b) => a.x - b.x).map((run) => run.text).join(' '))
    .join('\n')
}

function valueForLabel(lines: string[], label: RegExp) {
  const line = lines.find((candidate) => label.test(candidate))
  return line?.replace(label, '').replace(/^[\s:：–—-]+/, '').trim() ?? ''
}

function normalizeDate(value: string) {
  const iso = value.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`
  const dayFirst = value.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/)
  if (dayFirst) return `${dayFirst[3]}-${dayFirst[2].padStart(2, '0')}-${dayFirst[1].padStart(2, '0')}`
  const parsed = new Date(value)
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`
  }
  return ''
}

function parseMealPlan(value: string) {
  if (/\bHB\b|half[\s-]*board/i.test(value)) return 'Half board'
  if (/\bBB\b|bed\s*(?:and|&)\s*breakfast/i.test(value)) return 'Bed & breakfast'
  if (/\bFB\b|full[\s-]*board/i.test(value)) return 'Full board'
  if (/\bAI\b|all[\s-]*inclusive/i.test(value)) return 'All inclusive'
  if (/\bRO\b|room[\s-]*only/i.test(value)) return 'Room only'
  return value
}

function parseRoomCount(value: string) {
  const entries = [...value.matchAll(/\b(\d+)\s+((?:[a-z][a-z-]*\s+){0,2}rooms?)\b/gi)]
  if (entries.length) return String(entries.reduce((total, entry) => total + Number(entry[1]), 0))
  return value.match(/\b\d+\b/)?.[0].replace(/^0+(?=\d)/, '') ?? ''
}

function parseRoomType(value: string) {
  const roomTypes = [...value.matchAll(/\b\d+\s+((?:[a-z][a-z-]*\s+){0,2}rooms?)\b/gi)]
    .map((match) => match[1].replace(/\s+/g, ' ').trim())
  return [...new Set(roomTypes)].join(' + ')
}

function parseContacts(lines: string[]) {
  const contactLabel = /^\s*(?:contact\s*person(?:\s+and\s+(?:phone|no\.?)\s*)?|contact\s*(?:no\.?|number)|phone)/i
  const contactIndex = lines.findIndex((line) => contactLabel.test(line))
  if (contactIndex < 0) return { contactPerson: '', contactNumber: '' }

  const contactValue = valueForLabel(lines, contactLabel)
  const section = [contactValue, ...lines.slice(contactIndex + 1, contactIndex + 5)].filter(Boolean).join(' ')
  const pairs = [...section.matchAll(/([A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+)+)\s*[-–—]\s*(\+?\d[\d\s()-]{5,}\d)/g)]
  if (pairs.length) {
    return {
      contactPerson: [...new Set(pairs.map((pair) => pair[1].trim()))].join(', '),
      contactNumber: [...new Set(pairs.map((pair) => pair[2].trim().replace(/\s+/g, ' ')))].join(', '),
    }
  }

  const explicitName = valueForLabel(lines, /^\s*contact\s*person\b/i)
  const explicitNumber = valueForLabel(lines, /^\s*(?:contact\s*(?:no\.?|number)|phone)\b/i)
  const numberMatches = section.match(/\+?\d[\d\s()-]{5,}\d/g) ?? []
  return {
    contactPerson: explicitName.replace(/^and\s+(?:phone|no\.?)\s*/i, '').replace(/\s+\+?\d[\d\s()-]{5,}\d.*$/, '').trim(),
    contactNumber: explicitNumber || numberMatches[0]?.trim().replace(/\s+/g, ' ') || '',
  }
}

export function parseVoucherText(text: string): Partial<ReservationDraft> {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  const guestName = valueForLabel(lines, /^\s*(?:guest\s*name|lead\s*guest|name\s+of\s+guest|passenger\s*name)\b/i)
  const tourNumber = valueForLabel(lines, /^\s*(?:tour\s*(?:no\.?|number)\s*|booking\s*(?:reference|ref)\s*|reference\s*no\.?\s*)/i)
  const arrivalDate = normalizeDate(valueForLabel(lines, /^\s*(?:arrival(?:\s*date)?|check[ -]?in)\b/i))
  const departureDate = normalizeDate(valueForLabel(lines, /^\s*(?:departure(?:\s*date)?|check[ -]?out)\b/i))
  const pax = valueForLabel(lines, /^\s*(?:no\.?\s*(?:of\s*)?pax|pax)\b/i)
  const paxAdults = pax.match(/\b(\d+)\s*adults?\b/i)?.[1]
  const paxChildren = pax.match(/\b(\d+)\s*(?:children|child)\b/i)?.[1]
  const adults = paxAdults
    ?? valueForLabel(lines, /^\s*(?:no\.?\s*(?:of\s*)?)?adults?\b/i).match(/\d+/)?.[0]
    ?? (!paxChildren ? pax.match(/\b\d+\b/)?.[0] : undefined)
  const children = paxChildren
    ?? valueForLabel(lines, /^\s*(?:no\.?\s*(?:of\s*)?)?children?\b/i).match(/\d+/)?.[0]
  const roomsValue = valueForLabel(lines, /^\s*(?:no\.?\s*(?:of\s*)?)?rooms?\b/i)
  const rooms = roomsValue ? parseRoomCount(roomsValue) : ''
  const roomType = valueForLabel(lines, /^\s*room\s*type\b/i) || parseRoomType(roomsValue)
  const mealPlan = parseMealPlan(valueForLabel(lines, /^\s*(?:meal\s*plan|board\s*basis|basis)\b/i))
  const agencyValue = valueForLabel(lines, /^\s*(?:travel\s*agency|tour\s*operator|agency)\b/i)
  const voucherTitle = lines.find((line) => /\bvoucher\b/i.test(line)) ?? ''
  const agency = agencyValue || voucherTitle.match(/^\s*(.*?)\s+(?:amendment\s+)?voucher\b/i)?.[1]?.trim() || ''
  const rateLineIndex = lines.findIndex((line) => /^\s*rate\b/i.test(line))
  const rateLines = rateLineIndex < 0 ? [] : lines.slice(rateLineIndex, rateLineIndex + 4)
  const rateSection = rateLines.join(' ')
  const pricedRate = rateSection.match(/\b([A-Z]{3})\s*([\d,]+(?:\.\d{1,2})?)\b/i)
  const reversedRate = rateSection.match(/\b([\d,]+(?:\.\d{1,2})?)\s*([A-Z]{3})\b/i)
  const ratePerRoom = (pricedRate?.[2] ?? reversedRate?.[1] ?? rateSection.match(/\b\d[\d,.]*\b/)?.[0])?.replace(/,/g, '') ?? ''
  const currency = valueForLabel(lines, /^\s*currency\b/i)
    || pricedRate?.[1]?.toUpperCase()
    || reversedRate?.[2]?.toUpperCase()
  const dietaryRequirements = valueForLabel(lines, /^\s*(?:dietary\s*requirements|dietary|allergies)\b/i)
  const { contactPerson, contactNumber } = parseContacts(lines)

  return {
    ...(guestName ? { guestName } : {}),
    ...(agency ? { agency } : {}),
    ...(tourNumber ? { tourNumber } : {}),
    ...(arrivalDate ? { arrivalDate } : {}),
    ...(departureDate ? { departureDate } : {}),
    ...(adults ? { adults: adults.replace(/^0+(?=\d)/, '') } : {}),
    ...(children ? { children: children.replace(/^0+(?=\d)/, '') } : {}),
    ...(rooms ? { rooms } : {}),
    ...(roomType ? { roomType } : {}),
    ...(mealPlan ? { mealPlan } : {}),
    ...(ratePerRoom ? { ratePerRoom } : {}),
    ...(currency ? { currency: currency.toUpperCase() } : {}),
    ...(dietaryRequirements ? { dietaryRequirements } : {}),
    ...(contactPerson ? { contactPerson } : {}),
    ...(contactNumber ? { contactNumber } : {}),
  }
}

export async function extractVoucherDetails(file: File): Promise<Partial<ReservationDraft>> {
  const document = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
  const pageTexts: string[] = []
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber)
    const content = await page.getTextContent()
    pageTexts.push(pageText(content.items))
  }
  const text = pageTexts.join('\n')
  if (!text.trim()) throw new Error('No selectable text was found in this voucher. Please enter the reservation details manually.')
  return parseVoucherText(text)
}
