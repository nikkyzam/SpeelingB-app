/**
 * The children (and grown-ups) who have signed in on this device, so the
 * sign-in page can say "Who's learning today?" and a child just taps their
 * own picture. Only the login name, display name and avatar are kept, never a
 * password. The list belongs to the device, so it survives a sign-out
 * (it is in DEVICE_KEYS), and anyone can take a name off it.
 */
export const DEVICE_PROFILES_KEY = 'device_profiles'

/** Enough for a big family without turning the page into a list. */
export const MAX_DEVICE_PROFILES = 8

export interface DeviceProfile {
  /** What to sign in with: a child's login name or a grown-up's email. */
  login: string
  name: string
  avatar: string
  /** When they last signed in here (ms), newest first on the page. */
  lastUsed: number
}

const read = (): DeviceProfile[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(DEVICE_PROFILES_KEY) || '[]')
    if (!Array.isArray(raw)) return []
    return raw.filter(
      (p): p is DeviceProfile => !!p && typeof p.login === 'string' && p.login.length > 0 && typeof p.name === 'string'
    )
  } catch {
    return []
  }
}

const write = (profiles: DeviceProfile[]): void => {
  try {
    localStorage.setItem(DEVICE_PROFILES_KEY, JSON.stringify(profiles))
  } catch {
    /* storage full or blocked: the picker is a convenience, sign-in still works */
  }
  window.dispatchEvent(new Event('deviceProfilesUpdated'))
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** Everyone remembered on this device, most recent first. */
export const getDeviceProfiles = (): DeviceProfile[] => read().sort((a, b) => b.lastUsed - a.lastUsed)

/**
 * Remember (or refresh) someone who signed in here. `touch` moves them to the
 * front; a later name or avatar change only updates their picture in place.
 */
export const rememberDeviceProfile = (
  profile: { login: string; name: string; avatar?: string },
  { touch = true, now = Date.now() }: { touch?: boolean; now?: number } = {}
): void => {
  if (!profile.login.trim()) return
  const all = read()
  const existing = all.find((p) => same(p.login, profile.login))
  const next: DeviceProfile = {
    login: profile.login.trim(),
    name: profile.name.trim() || existing?.name || profile.login,
    avatar: profile.avatar || existing?.avatar || '🧒',
    lastUsed: touch || !existing ? now : existing.lastUsed,
  }
  if (existing && !touch && existing.name === next.name && existing.avatar === next.avatar) return
  const others = all.filter((p) => !same(p.login, profile.login))
  write([next, ...others].sort((a, b) => b.lastUsed - a.lastUsed).slice(0, MAX_DEVICE_PROFILES))
}

/** Take someone off this device's list (their account is untouched). */
export const forgetDeviceProfile = (login: string): void => {
  write(read().filter((p) => !same(p.login, login)))
}
