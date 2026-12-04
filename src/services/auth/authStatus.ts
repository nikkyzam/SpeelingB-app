import { create } from 'zustand'

/**
 * Whether anyone is signed in on this device.
 *
 * BrightHive needs every child signed in, so their learning is saved to their
 * own account and follows them. Until Firebase has said who (if anyone) is
 * signed in, the status is 'checking' and the app shows a short loading screen
 * rather than flashing the sign-in page at a child who is already signed in.
 */
export type AuthStatus = 'checking' | 'signedIn' | 'signedOut'

interface AuthStatusState {
  status: AuthStatus
  setStatus: (status: AuthStatus) => void
}

export const useAuthStatus = create<AuthStatusState>()((set) => ({
  status: 'checking',
  setStatus: (status) => set({ status }),
}))

/** If Firebase never answers (a broken connection), stop waiting after this long. */
export const AUTH_CHECK_TIMEOUT_MS = 8000
