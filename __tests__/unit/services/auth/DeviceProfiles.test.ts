import { describe, it, expect, beforeEach } from 'vitest'
import {
  DEVICE_PROFILES_KEY,
  MAX_DEVICE_PROFILES,
  forgetDeviceProfile,
  getDeviceProfiles,
  rememberDeviceProfile,
} from '@/services/auth/deviceProfiles'
import { DEVICE_KEYS, clearUserData } from '@/services/persistence/userKeys'

describe('the sign-in page remembers who uses this device', () => {
  beforeEach(() => localStorage.clear())

  it('starts empty', () => {
    expect(getDeviceProfiles()).toEqual([])
  })

  it('puts whoever signed in last first, once each', () => {
    rememberDeviceProfile({ login: 'josiah', name: 'Josiah', avatar: '🦁' }, { now: 1 })
    rememberDeviceProfile({ login: 'ava', name: 'Ava', avatar: '🐰' }, { now: 2 })
    rememberDeviceProfile({ login: 'JOSIAH', name: 'Josiah', avatar: '🦁' }, { now: 3 })
    expect(getDeviceProfiles().map((p) => p.name)).toEqual(['Josiah', 'Ava'])
  })

  it('updates a picture without moving it when only the avatar changes', () => {
    rememberDeviceProfile({ login: 'josiah', name: 'Josiah', avatar: '🦁' }, { now: 1 })
    rememberDeviceProfile({ login: 'ava', name: 'Ava', avatar: '🐰' }, { now: 2 })
    rememberDeviceProfile({ login: 'josiah', name: 'Josiah', avatar: '🐢' }, { touch: false, now: 9 })
    expect(getDeviceProfiles()).toMatchObject([
      { login: 'ava' },
      { login: 'josiah', avatar: '🐢', lastUsed: 1 },
    ])
  })

  it('never keeps a password', () => {
    rememberDeviceProfile({ login: 'josiah', name: 'Josiah', password: 'dove-seed-47' } as any)
    expect(localStorage.getItem(DEVICE_PROFILES_KEY)).not.toContain('dove-seed-47')
  })

  it(`keeps at most ${MAX_DEVICE_PROFILES}`, () => {
    for (let i = 0; i < MAX_DEVICE_PROFILES + 3; i++) rememberDeviceProfile({ login: `kid${i}`, name: `Kid ${i}` }, { now: i })
    const kept = getDeviceProfiles()
    expect(kept).toHaveLength(MAX_DEVICE_PROFILES)
    expect(kept[0].login).toBe(`kid${MAX_DEVICE_PROFILES + 2}`)
  })

  it('lets anyone take a name off', () => {
    rememberDeviceProfile({ login: 'josiah', name: 'Josiah' })
    rememberDeviceProfile({ login: 'ava', name: 'Ava' })
    forgetDeviceProfile('Josiah')
    expect(getDeviceProfiles().map((p) => p.login)).toEqual(['ava'])
  })

  it('shrugs off broken storage', () => {
    localStorage.setItem(DEVICE_PROFILES_KEY, '{not json')
    expect(getDeviceProfiles()).toEqual([])
    localStorage.setItem(DEVICE_PROFILES_KEY, JSON.stringify([{ name: 'no login' }, null]))
    expect(getDeviceProfiles()).toEqual([])
  })

  it('belongs to the device, so signing out keeps the pictures', () => {
    expect(DEVICE_KEYS as readonly string[]).toContain(DEVICE_PROFILES_KEY)
    rememberDeviceProfile({ login: 'josiah', name: 'Josiah' })
    clearUserData()
    expect(getDeviceProfiles()).toHaveLength(1)
  })
})
