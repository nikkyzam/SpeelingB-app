import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ThemeProvider } from '@/contexts/ThemeContext'

const h = vi.hoisted(() => ({ login: vi.fn(), signUp: vi.fn(), sendPasswordReset: vi.fn() }))
vi.mock('@/services/auth/AuthService', () => ({
  default: { login: h.login, signUp: h.signUp, sendPasswordReset: h.sendPasswordReset },
}))
vi.mock('@/components/common/ReadAloud', () => ({ default: () => null }))

import SignInGate from '@/components/auth/SignInGate'
import { useAuthStatus } from '@/services/auth/authStatus'
import { getDeviceProfiles, rememberDeviceProfile } from '@/services/auth/deviceProfiles'

const renderGate = () =>
  render(
    <ThemeProvider>
      <SignInGate>
        <p>The app itself</p>
      </SignInGate>
    </ThemeProvider>
  )

describe('nobody uses the app without signing in', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    localStorage.clear()
  })

  it('shows only a loading moment while sign-in is being checked', () => {
    useAuthStatus.getState().setStatus('checking')
    renderGate()
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
    expect(screen.queryByText('The app itself')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
  })

  it('shows the sign-in page, not the app, when nobody is signed in', () => {
    useAuthStatus.getState().setStatus('signedOut')
    renderGate()
    expect(screen.getByText('Welcome to BrightHive!')).toBeInTheDocument()
    expect(screen.getByLabelText('Login name or email')).toBeInTheDocument()
    expect(screen.queryByText('The app itself')).not.toBeInTheDocument()
    // No way round it: there is no guest button on the page.
    expect(screen.queryByText(/guest/i)).not.toBeInTheDocument()
  })

  it('opens the app once someone is signed in', () => {
    useAuthStatus.getState().setStatus('signedIn')
    renderGate()
    expect(screen.getByText('The app itself')).toBeInTheDocument()
  })

  it('signs in with a child’s login name', async () => {
    useAuthStatus.getState().setStatus('signedOut')
    h.login.mockResolvedValue({})
    renderGate()
    fireEvent.change(screen.getByLabelText('Login name or email'), { target: { value: 'josiah' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'dove-seed-47' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log In' }))
    await waitFor(() => expect(h.login).toHaveBeenCalledWith('josiah', 'dove-seed-47'))
  })

  it('says kindly when the login is wrong', async () => {
    useAuthStatus.getState().setStatus('signedOut')
    h.login.mockRejectedValue({ code: 'auth/invalid-credential' })
    renderGate()
    fireEvent.change(screen.getByLabelText('Login name or email'), { target: { value: 'josiah' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'nope123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log In' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong login or password')
  })

  it('lets a new family create an account from the sign-in page', async () => {
    useAuthStatus.getState().setStatus('signedOut')
    h.signUp.mockResolvedValue({})
    renderGate()
    fireEvent.click(screen.getByRole('button', { name: 'Create an account' }))
    fireEvent.change(screen.getByLabelText('Child’s nickname'), { target: { value: 'Ava' } })
    fireEvent.change(screen.getByLabelText('Grown-up email'), { target: { value: 'mum@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret1' } })
    fireEvent.change(screen.getByLabelText('Enter password again'), { target: { value: 'secret1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }))
    await waitFor(() => expect(h.signUp).toHaveBeenCalledWith('mum@example.com', 'secret1', 'Ava'))
  })
})

describe('signing in is easy for children', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    localStorage.clear()
    useAuthStatus.getState().setStatus('signedOut')
  })

  const twoChildren = () => {
    rememberDeviceProfile({ login: 'ava', name: 'Ava', avatar: '🐰' }, { now: 1 })
    rememberDeviceProfile({ login: 'josiah', name: 'Josiah', avatar: '🦁' }, { now: 2 })
  }

  it('asks who is learning when children have signed in here before', () => {
    twoChildren()
    renderGate()
    expect(screen.getByText('Who’s learning today?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Josiah/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ava/ })).toBeInTheDocument()
    expect(screen.queryByLabelText('Login name or email')).not.toBeInTheDocument()
  })

  it('needs only a password after a child taps their picture', async () => {
    twoChildren()
    h.login.mockResolvedValue({})
    renderGate()
    fireEvent.click(screen.getByRole('button', { name: /Josiah/ }))
    expect(screen.getByText('Hi Josiah!')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Your password'), { target: { value: 'dove-seed-47' } })
    fireEvent.click(screen.getByRole('button', { name: 'Log In' }))
    await waitFor(() => expect(h.login).toHaveBeenCalledWith('josiah', 'dove-seed-47'))
  })

  it('goes back to the pictures for “Not Josiah?”', () => {
    twoChildren()
    renderGate()
    fireEvent.click(screen.getByRole('button', { name: /Josiah/ }))
    fireEvent.click(screen.getByRole('button', { name: /Not Josiah/ }))
    expect(screen.getByText('Who’s learning today?')).toBeInTheDocument()
  })

  it('lets someone new type their login name', () => {
    twoChildren()
    renderGate()
    fireEvent.click(screen.getByRole('button', { name: /Someone else/ }))
    expect(screen.getByLabelText('Login name or email')).toHaveValue('')
    fireEvent.click(screen.getByRole('button', { name: /Back to pictures/ }))
    expect(screen.getByText('Who’s learning today?')).toBeInTheDocument()
  })

  it('takes a name off this device only when asked', () => {
    twoChildren()
    renderGate()
    fireEvent.click(screen.getByRole('button', { name: 'Remove a name' }))
    fireEvent.click(screen.getByRole('button', { name: 'Take Ava off this device' }))
    expect(getDeviceProfiles().map((p) => p.login)).toEqual(['josiah'])
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('button', { name: /Ava/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Josiah/ })).toBeInTheDocument()
  })

  it('goes straight to the form once the last name is removed', () => {
    rememberDeviceProfile({ login: 'ava', name: 'Ava' })
    renderGate()
    fireEvent.click(screen.getByRole('button', { name: 'Remove a name' }))
    fireEvent.click(screen.getByRole('button', { name: 'Take Ava off this device' }))
    expect(screen.getByLabelText('Login name or email')).toBeInTheDocument()
  })

  it('shows the password on request so a child can check it', () => {
    renderGate()
    const box = screen.getByLabelText('Password')
    expect(box).toHaveAttribute('type', 'password')
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(box).toHaveAttribute('type', 'text')
    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(box).toHaveAttribute('type', 'password')
  })

  it('tells a child who forgot their password to ask their grown-up', () => {
    renderGate()
    fireEvent.click(screen.getByRole('button', { name: 'Forgot your password?' }))
    expect(screen.getByText(/ask the grown-up who made your login/i)).toBeInTheDocument()
  })

  it('emails a grown-up a reset link', async () => {
    h.sendPasswordReset.mockResolvedValue(undefined)
    renderGate()
    fireEvent.change(screen.getByLabelText('Login name or email'), { target: { value: 'mum@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Forgot your password?' }))
    expect(screen.getByLabelText('Grown-up email')).toHaveValue('mum@example.com')
    fireEvent.click(screen.getByRole('button', { name: 'Email me a link' }))
    await waitFor(() => expect(h.sendPasswordReset).toHaveBeenCalledWith('mum@example.com'))
    expect(await screen.findByRole('status')).toHaveTextContent('We sent a link to mum@example.com')
  })
})
