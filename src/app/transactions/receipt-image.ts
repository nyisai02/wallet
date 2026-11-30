import { money, transactionReference, type Transaction } from '../wallet/wallet-model'

const receiptDate = new Intl.DateTimeFormat('en', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
})

const font = '"Segoe UI", Arial, sans-serif'
const valueFont = '600 16px ' + font
const referenceFont = '500 15px Consolas, monospace'
const width = 520
const paperInset = 24
const contentInset = 54
const headerBottom = 258
const lineHeight = 23
const valueWidth = 266

export function createReceiptImage(
  transaction: Transaction,
  source: 'Demo Wallet sandbox' | 'Standalone preview',
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Receipt images are unavailable in this browser.')

  const reference = transactionReference(transaction)
  const details = []
  if (transaction.name && transaction.name !== transaction.category) {
    const label = transaction.category === 'Money sent' ? 'Recipient' : 'Description'
    details.push({ label, value: transaction.name, font: valueFont })
  }
  details.push({ label: 'Date and time', value: receiptDate.format(transaction.date), font: valueFont })
  if (reference) details.push({ label: 'Reference', value: reference, font: referenceFont })

  const rows = details.map(detail => {
    context.font = detail.font
    const lines = wrapText(context, detail.value)
    return { ...detail, lines, height: 27 + lines.length * lineHeight }
  })
  const rowsTop = headerBottom + 54
  const footerTop = rowsTop + rows.reduce((total, row) => total + row.height, 0) + 12
  const height = footerTop + 72
  const scale = 2
  canvas.width = width * scale
  canvas.height = height * scale
  context.scale(scale, scale)
  context.textBaseline = 'top'

  context.fillStyle = '#eaf0f8'
  context.fillRect(0, 0, width, height)
  context.beginPath()
  context.roundRect(paperInset, paperInset, width - paperInset * 2, height - paperInset * 2, 23)
  context.clip()
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)

  const gradient = context.createLinearGradient(paperInset, paperInset, width - paperInset, headerBottom)
  gradient.addColorStop(0, '#142c62')
  gradient.addColorStop(1, '#2459bb')
  context.fillStyle = gradient
  context.fillRect(0, 0, width, headerBottom)
  context.strokeStyle = '#ffffff16'
  context.lineWidth = 16
  context.beginPath()
  context.arc(478, 30, 112, 0, Math.PI * 2)
  context.stroke()
  context.beginPath()
  context.arc(478, 30, 146, 0, Math.PI * 2)
  context.stroke()

  context.fillStyle = '#ffffff'
  context.font = '700 27px ' + font
  context.fillText('MyBank.', contentInset, 50)
  context.textAlign = 'right'
  context.fillStyle = '#dae8ff'
  context.font = '600 14px ' + font
  context.fillText('Transaction receipt', width - contentInset, 58)

  context.fillStyle = '#dbf8eb'
  context.beginPath()
  context.roundRect(width / 2 - 62, 106, 124, 32, 16)
  context.fill()
  context.strokeStyle = '#0a7055'
  context.lineWidth = 2
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.beginPath()
  context.moveTo(213, 122)
  context.lineTo(217, 126)
  context.lineTo(224, 118)
  context.stroke()
  context.textAlign = 'left'
  context.fillStyle = '#0a604b'
  context.font = '700 14px ' + font
  context.fillText('Completed', 233, 112)

  const currency = transaction.currency ?? (source === 'Standalone preview' ? 'MMK' : undefined)
  const amount = [currency, money(transaction.amount)].filter(Boolean).join(' ')
  context.textAlign = 'center'
  context.fillStyle = '#ffffff'
  context.font = '700 48px ' + font
  context.fillText(amount, width / 2, 150, width - contentInset * 2)
  context.fillStyle = '#dae8ff'
  context.font = '600 17px ' + font
  context.fillText(transaction.category, width / 2, 213, width - contentInset * 2)

  context.textAlign = 'left'
  context.fillStyle = '#192c4a'
  context.font = '700 18px ' + font
  context.fillText('Transaction details', contentInset, headerBottom + 25)
  let rowTop = rowsTop
  for (const row of rows) {
    context.fillStyle = '#e3eaf3'
    context.fillRect(contentInset, rowTop, width - contentInset * 2, 1)
    context.textAlign = 'left'
    context.fillStyle = '#526580'
    context.font = '500 15px ' + font
    context.fillText(row.label, contentInset, rowTop + 13)
    context.textAlign = 'right'
    context.fillStyle = '#192c4a'
    context.font = row.font
    row.lines.forEach((line, index) => {
      context.fillText(line, width - contentInset, rowTop + 13 + index * lineHeight)
    })
    rowTop += row.height
  }

  context.fillStyle = '#f0f5fc'
  context.fillRect(paperInset, footerTop, width - paperInset * 2, 48)
  context.textAlign = 'center'
  context.fillStyle = '#475d79'
  context.font = '600 13px ' + font
  context.fillText(source, width / 2, footerTop + 15)

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('Could not generate a receipt image.'))
    }, 'image/png')
  })
}

function wrapText(context: CanvasRenderingContext2D, value: string): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of value.trim().split(/\s+/u)) {
    const candidate = line ? line + ' ' + word : word
    if (context.measureText(candidate).width <= valueWidth) {
      line = candidate
      continue
    }

    if (line) lines.push(line)
    line = ''
    for (const character of word) {
      if (line && context.measureText(line + character).width > valueWidth) {
        lines.push(line)
        line = ''
      }
      line += character
    }
  }
  if (line) lines.push(line)
  return lines
}
