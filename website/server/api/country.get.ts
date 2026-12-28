import { isCountry } from '#shared/reactions'

// The country the visitor is in, as the edge sees it — for the hero's
// reactions, whose `country` switch puts it on the sender's lines. Read off
// Vercel's geo header, which is set per request at the edge and never
// reaches the client any other way; a local dev server has no such header
// and answers `null`. So does a code the mutation would refuse.
// Never cached: it is a fact about the request, not about the page.
export default defineEventHandler((event) => {
  const code = getRequestHeader(event, 'x-vercel-ip-country')
  return { country: code && isCountry(code) ? code : null }
})
