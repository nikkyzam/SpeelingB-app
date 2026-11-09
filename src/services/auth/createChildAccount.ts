import { initializeApp, deleteApp } from 'firebase/app'
import { getAuth, createUserWithEmailAndPassword, updateProfile, signOut } from 'firebase/auth'
import { getFirestore, doc, setDoc } from 'firebase/firestore'
import { firebaseConfig } from '../../config/firebase'
import { loginEmail } from './childLogin'

export interface NewChild {
  /** The name the app greets them by. */
  name: string
  /** A login name ("josiah") or an email. */
  login: string
  password: string
  /** Start them on a private word list (e.g. the 2026 School Bee list). */
  wordList?: string
}

export interface CreatedChild {
  uid: string
  name: string
  email: string
}

/**
 * Make a login for a child without signing anyone out.
 *
 * Creating an account with the app's own Firebase connection would sign this
 * device into the new account, logging the grown-up out. So it is made on a
 * separate, short-lived connection that is closed again straight after. The
 * child's document is written while signed in as the child, which the
 * security rules allow (a user may create their own document).
 */
export async function createChildAccount(child: NewChild): Promise<CreatedChild> {
  const name = child.name.trim()
  const email = loginEmail(child.login)
  const helper = initializeApp(firebaseConfig, `add-child-${Date.now()}`)
  try {
    const helperAuth = getAuth(helper)
    const { user } = await createUserWithEmailAndPassword(helperAuth, email, child.password)
    try {
      await updateProfile(user, { displayName: name })
      const data: Record<string, unknown> = {
        userData: { id: user.uid, name, email },
        lastUpdated: new Date().toISOString(),
      }
      // A partial progress map is safe: the device fills in every other field from its defaults.
      if (child.wordList) data.progress = { wordList: child.wordList, selectedGroup: 0 }
      await setDoc(doc(getFirestore(helper), 'users', user.uid), data, { merge: true })
    } catch (error) {
      // The login exists even if the name or document didn't save; the first
      // sign-in creates the document anyway, so this is not worth failing over.
      console.error('Child account made, but its details did not all save:', error)
    }
    await signOut(helperAuth).catch(() => {})
    return { uid: user.uid, name, email }
  } finally {
    await deleteApp(helper).catch(() => {})
  }
}

export default createChildAccount
