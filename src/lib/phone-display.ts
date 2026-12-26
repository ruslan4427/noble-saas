// How a stored phone is shown to people vs dialled. US/CA numbers (10 digits, or 11 with a leading 1)
// show as "+1 (303) 210-1850" and dial as E.164 "+13032101850". Anything else is left as stored.
const nanp = (raw: string) => /^\+?1?(\d{3})(\d{3})(\d{4})$/.exec(raw.replace(/[\s().-]/g, ''))

export function displayPhone(raw: string): string {
  const m = nanp(raw)
  return m ? `+1 (${m[1]}) ${m[2]}-${m[3]}` : raw.trim()
}

export function telHref(raw: string): string {
  const m = nanp(raw)
  if (m) return `tel:+1${m[1]}${m[2]}${m[3]}`
  const d = raw.replace(/[^\d+]/g, '')
  return `tel:${d.startsWith('+') ? d : `+${d}`}`
}
