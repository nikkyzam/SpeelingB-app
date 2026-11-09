import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({
  initializeApp: vi.fn((_config: unknown, name: string) => ({ name })),
  deleteApp: vi.fn().mockResolvedValue(undefined),
  getAuth: vi.fn((app: any) => ({ app })),
  createUser: vi.fn(),
  updateProfile: vi.fn().mockResolvedValue(undefined),
  signOut: vi.fn().mockResolvedValue(undefined),
  getFirestore: vi.fn((app: any) => ({ app })),
  doc: vi.fn((db: any, ...path: string[]) => ({ db, path: path.join('/') })),
  setDoc: vi.fn().mockResolvedValue(undefined),
  mainAuth: { currentUser: { uid: 'grown-up' } },
}))

vi.mock('firebase/app', () => ({ initializeApp: h.initializeApp, deleteApp: h.deleteApp }))
vi.mock('firebase/auth', () => ({
  getAuth: h.getAuth,
  createUserWithEmailAndPassword: h.createUser,
  updateProfile: h.updateProfile,
  signOut: h.signOut,
}))
vi.mock('firebase/firestore', () => ({ getFirestore: h.getFirestore, doc: h.doc, setDoc: h.setDoc }))
vi.mock('@/config/firebase', () => ({ firebaseConfig: { projectId: 'test' }, auth: h.mainAuth, db: {} }))

import { createChildAccount } from '@/services/auth/createChildAccount'
import {
  KID_LOGIN_DOMAIN,
  easyPassword,
  isLoginName,
  loginEmail,
  loginLabel,
  suggestLoginName,
} from '@/services/auth/childLogin'

describe('a child can sign in with a login name instead of an email', () => {
  it('turns a login name into the address it was made with', () => {
    expect(loginEmail('  Josiah ')).toBe(`josiah@${KID_LOGIN_DOMAIN}`)
  })

  it('leaves a real email alone', () => {
    expect(loginEmail(' mum@example.com ')).toBe('mum@example.com')
  })

  it('shows a grown-up the login name, not the made-up address', () => {
    expect(loginLabel(`josiah@${KID_LOGIN_DOMAIN}`)).toBe('josiah')
    expect(loginLabel('mum@example.com')).toBe('mum@example.com')
  })

  it('only accepts simple login names', () => {
    expect(isLoginName('josiah2')).toBe(true)
    expect(isLoginName('Mary.Ann')).toBe(true)
    expect(isLoginName('jo')).toBe(false)
    expect(isLoginName('mary ann')).toBe(false)
    expect(isLoginName('josiah!')).toBe(false)
  })

  it('suggests a login name from the child’s name', () => {
    expect(suggestLoginName('Mary Ann')).toBe('maryann')
    expect(suggestLoginName('Zoë')).toBe('zoe')
  })

  it('makes easy passwords long enough for Firebase', () => {
    for (let i = 0; i < 50; i++) {
      const pw = easyPassword()
      expect(pw).toMatch(/^[a-z]+-[a-z]+-\d{2}$/)
      expect(pw.length).toBeGreaterThanOrEqual(6)
    }
  })
})

describe('a grown-up makes a child account without being signed out', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    h.createUser.mockResolvedValue({ user: { uid: 'kid-9' } })
  })

  it('uses its own short-lived connection, never the app’s own sign-in', async () => {
    await createChildAccount({ name: 'Josiah', login: 'josiah', password: 'dove-seed-47' })

    const helper = h.initializeApp.mock.results[0].value
    expect(helper.name).toMatch(/^add-child-/)
    const [authUsed, email, password] = h.createUser.mock.calls[0]
    expect(authUsed).toEqual({ app: helper })
    expect(authUsed).not.toBe(h.mainAuth)
    expect(email).toBe(`josiah@${KID_LOGIN_DOMAIN}`)
    expect(password).toBe('dove-seed-47')
    // The helper is signed out and closed; the grown-up's session is untouched.
    expect(h.signOut).toHaveBeenCalledWith({ app: helper })
    expect(h.deleteApp).toHaveBeenCalledWith(helper)
    expect(h.mainAuth.currentUser).toEqual({ uid: 'grown-up' })
  })

  it('saves the name and the starting word list on the child’s own document', async () => {
    const made = await createChildAccount({ name: ' Josiah ', login: 'josiah', password: 'secret1', wordList: 'school-2026' })

    expect(made).toEqual({ uid: 'kid-9', name: 'Josiah', email: `josiah@${KID_LOGIN_DOMAIN}` })
    expect(h.updateProfile).toHaveBeenCalledWith({ uid: 'kid-9' }, { displayName: 'Josiah' })
    const [ref, data, opts] = h.setDoc.mock.calls[0]
    expect(ref.path).toBe('users/kid-9')
    expect(data.userData).toEqual({ id: 'kid-9', name: 'Josiah', email: `josiah@${KID_LOGIN_DOMAIN}` })
    expect(data.progress).toEqual({ wordList: 'school-2026', selectedGroup: 0 })
    expect(opts).toEqual({ merge: true })
  })

  it('leaves progress alone when no list is chosen', async () => {
    await createChildAccount({ name: 'Ava', login: 'ava@example.com', password: 'secret1' })
    expect(h.setDoc.mock.calls[0][1].progress).toBeUndefined()
  })

  it('reports a taken login name and still closes the helper', async () => {
    h.createUser.mockRejectedValue({ code: 'auth/email-already-in-use' })
    await expect(createChildAccount({ name: 'Jo', login: 'josiah', password: 'secret1' })).rejects.toEqual({
      code: 'auth/email-already-in-use',
    })
    expect(h.deleteApp).toHaveBeenCalled()
    expect(h.setDoc).not.toHaveBeenCalled()
  })

  it('still counts as made when only the details fail to save', async () => {
    h.setDoc.mockRejectedValueOnce(new Error('offline'))
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(createChildAccount({ name: 'Jo', login: 'joanna', password: 'secret1' })).resolves.toMatchObject({ uid: 'kid-9' })
    spy.mockRestore()
  })
})
