/** US numbers typed without +1 are accepted, as on the salon page; anything else needs the + form. */
export function toE164(raw: string): string | null {
  const t = raw.trim()
  if (!t) return ''
  const digits = t.replace(/\D/g, '')
  if (t.startsWith('+')) return /^[1-9]\d{6,14}$/.test(digits) ? `+${digits}` : null
  if (digits.length === 10) return `+1${digits}`
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`
  return null
}
