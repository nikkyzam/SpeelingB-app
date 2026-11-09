import React, { useState } from 'react'
import Button from '../common/Button'
import { createChildAccount, CreatedChild } from '../../services/auth/createChildAccount'
import { easyPassword, isLoginName, loginLabel, suggestLoginName, tidyLoginName } from '../../services/auth/childLogin'
import { friendlyAuthError } from '../../services/auth/authErrors'
import { PRIVATE_LISTS } from '../../services/wordLists'
import './AddChildAccount.css'

interface Props {
  /** Called after an account is made, e.g. to refresh a list of learners. */
  onCreated?: (child: CreatedChild) => void
}

/**
 * A grown-up makes a login for a child, right here, without signing out.
 * Children get a plain login name instead of an email, and an easy password.
 */
const AddChildAccount: React.FC<Props> = ({ onCreated }) => {
  const [name, setName] = useState('')
  const [login, setLogin] = useState('')
  const [loginEdited, setLoginEdited] = useState(false)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [wordList, setWordList] = useState<string>(PRIVATE_LISTS[0]?.id ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [made, setMade] = useState<{ name: string; login: string; password: string } | null>(null)

  const changeName = (value: string) => {
    setName(value)
    if (!loginEdited) setLogin(suggestLoginName(value))
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    const typed = login.trim()
    if (!name.trim()) return setError('Please type the child’s name.')
    if (!typed.includes('@') && !isLoginName(typed)) {
      return setError('Login names use 3 to 30 letters or numbers (no spaces), like josiah or josiah2.')
    }
    if (password.length < 6) return setError('Please pick a password with at least 6 characters.')
    setBusy(true)
    try {
      const child = await createChildAccount({ name, login: typed, password, wordList: wordList || undefined })
      setMade({ name: child.name, login: loginLabel(child.email), password })
      onCreated?.(child)
    } catch (err: any) {
      setError(
        err?.code === 'auth/email-already-in-use'
          ? typed.includes('@')
            ? 'That email already has an account.'
            : `The login name “${tidyLoginName(typed)}” is taken. Try adding a number, like ${tidyLoginName(typed)}2.`
          : friendlyAuthError(err)
      )
    } finally {
      setBusy(false)
    }
  }

  const startAgain = () => {
    setMade(null)
    setName('')
    setLogin('')
    setLoginEdited(false)
    setPassword('')
    setShowPassword(false)
    setError('')
  }

  if (made) {
    return (
      <div className="add-child-done" role="status">
        <h4>✅ {made.name}’s account is ready</h4>
        <p>Write these down and keep them somewhere safe:</p>
        <dl className="add-child-login">
          <dt>Login name</dt>
          <dd>{made.login}</dd>
          <dt>Password</dt>
          <dd>{made.password}</dd>
        </dl>
        <p className="add-child-how">
          To sign in on {made.name}’s device: <strong>Home</strong> → <strong>Save progress</strong> →{' '}
          <strong>Save family progress</strong>, then type the login name and password.
        </p>
        <Button variant="secondary" onClick={startAgain}>Add another child</Button>
      </div>
    )
  }

  return (
    <form className="add-child" onSubmit={submit}>
      <label>
        Child’s name
        <input value={name} onChange={(e) => changeName(e.target.value)} placeholder="e.g. Josiah" maxLength={40} required />
      </label>
      <label>
        Login name
        <input
          value={login}
          onChange={(e) => {
            setLogin(e.target.value)
            setLoginEdited(true)
          }}
          placeholder="e.g. josiah"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="off"
          maxLength={80}
          required
        />
        <span className="add-child-hint">What they type to sign in. An email works too.</span>
      </label>
      <label>
        Password
        <span className="add-child-row">
          <input
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
          />
          <button
            type="button"
            className="btn btn-secondary add-child-small"
            onClick={() => {
              setPassword(easyPassword())
              setShowPassword(true)
            }}
          >
            Make one
          </button>
        </span>
        <span className="add-child-hint">At least 6 characters.</span>
      </label>
      {PRIVATE_LISTS.length > 0 && (
        <label>
          Words to start on
          <select value={wordList} onChange={(e) => setWordList(e.target.value)}>
            {PRIVATE_LISTS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.icon} {l.title}
              </option>
            ))}
            <option value="">🐝 The Bee levels</option>
          </select>
        </label>
      )}
      {error && <p className="add-child-error" role="alert">{error}</p>}
      <Button type="submit" disabled={busy}>{busy ? 'Making the account…' : 'Create account'}</Button>
    </form>
  )
}

export default AddChildAccount
