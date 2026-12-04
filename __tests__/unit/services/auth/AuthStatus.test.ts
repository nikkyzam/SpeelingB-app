import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const h = vi.hoisted(() => ({ listener: null as null | ((user: any) => Promise<void> | void) }))

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, db: {} }))
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn((_auth: unknown, cb: (user: any) => void) => {
    h.listener = cb
    return () => {}
  }),
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  updateProfile: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('@/services/persistence/FirebaseSync', () => ({
  default: { syncFromServer: vi.fn(), syncToServer: vi.fn(), resetHydration: vi.fn(), ensureUserDocument: vi.fn() },
}))
vi.mock('@/services/wordLists', () => ({ refreshPrivateLists: vi.fn() }))

import { AuthService } from '@/services/auth/AuthService'
import { useAuthStatus, AUTH_CHECK_TIMEOUT_MS } from '@/services/auth/authStatus'
import { useUserStore } from '@/stores/userStore'

describe('the app knows whether anyone is signed in', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useAuthStatus.getState().setStatus('checking')
    h.listener = null
  })
  afterEach(() => vi.useRealTimers())

  it('is signed out when Firebase reports nobody', async () => {
    AuthService.init()
    await h.listener!(null)
    expect(useAuthStatus.getState().status).toBe('signedOut')
  })

  it('is signed in only after the child is in the store', async () => {
    AuthService.init()
    await h.listener!({
      uid: 'kid-1',
      displayName: 'Josiah',
      email: 'josiah@kids.example',
      getIdTokenResult: async () => ({ claims: {} }),
    })
    expect(useAuthStatus.getState().status).toBe('signedIn')
    expect(useUserStore.getState().user).toMatchObject({ id: 'kid-1', name: 'Josiah', isGuest: false })
  })

  it('stops waiting and asks for sign-in if Firebase never answers', () => {
    AuthService.init()
    vi.advanceTimersByTime(AUTH_CHECK_TIMEOUT_MS - 1)
    expect(useAuthStatus.getState().status).toBe('checking')
    vi.advanceTimersByTime(1)
    expect(useAuthStatus.getState().status).toBe('signedOut')
  })

  it('does not undo a sign-in that came before the time limit', async () => {
    AuthService.init()
    await h.listener!({ uid: 'kid-2', displayName: 'Ava', email: null, getIdTokenResult: async () => ({ claims: {} }) })
    vi.advanceTimersByTime(AUTH_CHECK_TIMEOUT_MS)
    expect(useAuthStatus.getState().status).toBe('signedIn')
  })
})
