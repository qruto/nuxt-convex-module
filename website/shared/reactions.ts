// THE REACTIONS' NAMES — shared by the hero plate (LiveReactions.vue) and
// the mutation that takes a reaction (convex/reactions.ts), so the two
// agree on what a name is. Every visitor sends as one: a short plain word
// drawn for them on arrival and kept in the browser, which they can type
// over or shuffle. Nothing else is free text: the country is a code from the
// list below. The server adds its word filter on top of the name check.

/** The keys, in the deck's order; a reaction's `kind` is an index into this. */
export const KINDS = ['👋', '👀', '🧡', '🚀'] as const

/** Short plain words a visitor is handed on arrival. */
const NAMES = [
  'otter', 'ember', 'pixel', 'lumen', 'quartz', 'comet', 'falcon', 'maple',
  'nimbus', 'raven', 'tundra', 'vortex', 'zephyr', 'cobalt', 'orbit', 'pebble',
  'sable', 'willow', 'kestrel', 'basalt', 'linen', 'harbor', 'juniper', 'delta',
] as const

/** Names a visitor cannot take: they would read as someone official. */
const RESERVED = ['admin', 'convex', 'nuxt', 'vue', 'mod', 'staff', 'system', 'team']

/** Two to seven lowercase letters. */
const NAME = /^[a-z]{2,7}$/

/** ISO 3166-1 alpha-2, plus `XK` for Kosovo, which the edge reports too. */
const COUNTRIES = new Set((
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ '
  + 'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR '
  + 'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP '
  + 'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT '
  + 'MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW '
  + 'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ '
  + 'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW XK'
).split(' '))

/** A reason to refuse `name`, or `null` if it is fine. */
export function checkName(name: string): string | null {
  if (!NAME.test(name)) return 'a name is 2 to 7 letters'
  if (RESERVED.includes(name)) return `"${name}" is reserved`
  return null
}

/** Whether `code` is a country's two-letter code. */
export function isCountry(code: string): boolean {
  return COUNTRIES.has(code)
}

/** Another name from the list, never the one just held. */
export function drawName(not?: string): string {
  let name: string
  do name = NAMES[Math.floor(Math.random() * NAMES.length)]!
  while (name === not)
  return name
}
