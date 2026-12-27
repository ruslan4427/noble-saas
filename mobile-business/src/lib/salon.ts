export { loadOwnSalon, type OwnSalon } from './data'
import { API_BASE } from './config'

/** The public booking page, in the same form as the web dashboard shows it: noblelink.app/salon/<slug>. */
export const bookingLink = (slug: string) => `${API_BASE}/salon/${slug}`
/** The link without https://, for display. */
export const bookingLinkText = (slug: string) => bookingLink(slug).replace(/^https?:\/\//, '').replace(/^www\./, '')
