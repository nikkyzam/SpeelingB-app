import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ThemeProvider } from '@/contexts/ThemeContext'

const h = vi.hoisted(() => ({ login: vi.fn(), signUp: vi.fn() }))
vi.mock('@/services/auth/AuthService', () => ({ default: { login: h.login, signUp: h.signUp } }))

import SignInGate from '@/components/auth/SignInGate'
import { useAuthStatus } from '@/services/auth/authStatus'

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
