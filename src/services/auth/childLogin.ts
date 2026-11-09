/**
 * Children don't have email addresses, so a child's account can use a plain
 * login name ("josiah") instead. Firebase only signs in with an email, so a
 * login name is stored as an address on the app's own domain that no mail is
 * ever sent to. Grown-ups type the name; the address never needs to be shown.
 */
export const KID_LOGIN_DOMAIN = 'kids.spellingb-5ebae.web.app'

/** Letters, numbers, dots, dashes and underscores; 3 to 30 of them. */
export const LOGIN_NAME_RULE = /^[a-z0-9][a-z0-9._-]{2,29}$/

/** What a grown-up typed, tidied: trimmed and lower case. */
export const tidyLoginName = (typed: string): string => typed.trim().toLowerCase()

/** Is this a usable login name (not an email)? */
export const isLoginName = (typed: string): boolean => LOGIN_NAME_RULE.test(tidyLoginName(typed))

/**
 * The email Firebase signs in with: an email stays as it is, a login name
 * becomes `name@KID_LOGIN_DOMAIN`.
 */
export const loginEmail = (typed: string): string => {
  const value = typed.trim()
  return value.includes('@') ? value : `${tidyLoginName(value)}@${KID_LOGIN_DOMAIN}`
}

/** How to show an account's login to a grown-up: the name for a child login, else the email. */
export const loginLabel = (email?: string | null): string => {
  const value = (email || '').trim()
  const suffix = `@${KID_LOGIN_DOMAIN}`
  return value.toLowerCase().endsWith(suffix) ? value.slice(0, -suffix.length) : value
}

/** A login name suggested from the child's name: "Mary Ann" → "maryann". */
export const suggestLoginName = (childName: string): string =>
  childName
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 30)

const WORDS = ['sun', 'bee', 'star', 'hope', 'lamb', 'dove', 'rock', 'seed', 'rain', 'leaf', 'kind', 'joy', 'light', 'tree', 'bird', 'lake']

/** An easy password a child can type: two short words and a number, e.g. "dove-seed-47". */
export const easyPassword = (random: () => number = Math.random): string => {
  const pick = () => WORDS[Math.floor(random() * WORDS.length)]
  const number = 10 + Math.floor(random() * 90)
  return `${pick()}-${pick()}-${number}`
}
