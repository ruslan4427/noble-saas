// One place for where barber and owner photos live, used by the web dashboard and the business app, so a photo
// uploaded in one shows in the other: bucket "avatars", `staff/<staff id>.<ext>` or `managers/<org id>.<ext>`,
// stored as its public URL in staff.avatar_url / organizations.owner_avatar_url.
export const AVATAR_BUCKET = 'avatars'
export const staffAvatarPath = (staffId: string) => `staff/${staffId}`
export const ownerAvatarPath = (orgId: string) => `managers/${orgId}`

/** `?t=` changes on every upload, so phones and browsers drop the cached old photo (the file name stays the same). */
export function avatarPublicUrl(supabaseUrl: string, filePath: string, t = Date.now()): string {
  return `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/${AVATAR_BUCKET}/${filePath}?t=${t}`
}
