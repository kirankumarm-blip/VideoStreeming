import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Login from './Login';
import { api } from '../services/api';

jest.mock('../components/Background3D', () => () => <div data-testid="bg-3d" />);

jest.mock('../context/LanguageContext', () => ({
  useLanguage: () => ({
    t: (key) => key
  })
}));

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    login: jest.fn(),
    isAuthenticated: false,
    user: null
  })
}));

jest.mock('../services/api', () => ({
  api: {
    auth: {
      login: jest.fn(),
      otp: jest.fn(),
      forgotPassword: jest.fn(),
      resetPassword: jest.fn()
    }
  },
  clearTokens: jest.fn(),
  isValidToken: jest.fn(() => false),
  setSessionData: jest.fn(),
  SESSION_TTL_MS: jest.requireActual('../services/api').SESSION_TTL_MS
}));

describe('Admin Login Forgot-Password & Reset-Password API Integration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('calls api.auth.forgotPassword, never displays or autofills RESET-MOCK-123, and switches to reset form', async () => {
    api.auth.forgotPassword.mockResolvedValueOnce({
      status: 200,
      message: 'If an account is registered with that email address, password reset instructions have been sent.'
    });

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText('auth.forgotPassword'));

    const emailInput = screen.getByPlaceholderText('name@example.com');
    fireEvent.change(emailInput, { target: { value: 'admin@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'auth.sendResetLink' }));

    await waitFor(() => {
      expect(api.auth.forgotPassword).toHaveBeenCalledTimes(1);
    });
    expect(api.auth.forgotPassword).toHaveBeenCalledWith('admin@example.com');

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Enter token')).toBeInTheDocument();
    });

    const tokenInput = screen.getByPlaceholderText('Enter token');
    expect(tokenInput.value).toBe('');
    expect(screen.queryByText(/RESET-MOCK-123/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(
        'If an account is registered with that email address, password reset instructions have been sent.'
      )
    ).toBeInTheDocument();
  });

  test('displays error and stays on forgot-password form when forgotPassword API fails', async () => {
    api.auth.forgotPassword.mockRejectedValueOnce(new Error('Mail service unavailable'));

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText('auth.forgotPassword'));
    fireEvent.change(screen.getByPlaceholderText('name@example.com'), {
      target: { value: 'admin@example.com' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'auth.sendResetLink' }));

    await waitFor(() => {
      expect(screen.getByText(/Mail service unavailable/i)).toBeInTheDocument();
    });
    expect(screen.queryByPlaceholderText('Enter token')).not.toBeInTheDocument();
  });

  test('calls api.auth.resetPassword with user-entered reset token and returns to login on success', async () => {
    api.auth.forgotPassword.mockResolvedValueOnce({
      status: 200,
      message: 'Reset instructions sent.'
    });
    api.auth.resetPassword.mockResolvedValueOnce({
      status: 200,
      message: 'Password reset successfully. Please login with your new password.'
    });

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText('auth.forgotPassword'));
    fireEvent.change(screen.getByPlaceholderText('name@example.com'), {
      target: { value: 'admin@example.com' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'auth.sendResetLink' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Enter token')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Enter token'), {
      target: { value: 'real-server-token-9f8a7b' }
    });
    fireEvent.change(screen.getByPlaceholderText('auth.passwordMin'), {
      target: { value: 'NewSecurePass1!' }
    });
    fireEvent.change(screen.getByPlaceholderText('auth.reenterPassword'), {
      target: { value: 'NewSecurePass1!' }
    });

    fireEvent.click(screen.getByRole('button', { name: 'auth.updatePassword' }));

    await waitFor(() => {
      expect(api.auth.resetPassword).toHaveBeenCalledTimes(1);
    });
    expect(api.auth.resetPassword).toHaveBeenCalledWith(
      'admin@example.com',
      'real-server-token-9f8a7b',
      'NewSecurePass1!'
    );

    await waitFor(() => {
      expect(
        screen.getByText('Password reset successfully. Please login with your new password.')
      ).toBeInTheDocument();
    });
  });

  test('displays error when resetPassword API rejects an invalid or expired token', async () => {
    api.auth.forgotPassword.mockResolvedValueOnce({
      status: 200,
      message: 'Reset instructions sent.'
    });
    api.auth.resetPassword.mockRejectedValueOnce(new Error('Invalid or expired password reset token.'));

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText('auth.forgotPassword'));
    fireEvent.change(screen.getByPlaceholderText('name@example.com'), {
      target: { value: 'admin@example.com' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'auth.sendResetLink' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Enter token')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Enter token'), {
      target: { value: 'expired-token' }
    });
    fireEvent.change(screen.getByPlaceholderText('auth.passwordMin'), {
      target: { value: 'NewSecurePass1!' }
    });
    fireEvent.change(screen.getByPlaceholderText('auth.reenterPassword'), {
      target: { value: 'NewSecurePass1!' }
    });

    fireEvent.click(screen.getByRole('button', { name: 'auth.updatePassword' }));

    await waitFor(() => {
      expect(screen.getByText(/Invalid or expired password reset token\./i)).toBeInTheDocument();
    });
    expect(screen.getByPlaceholderText('Enter token')).toBeInTheDocument();
  });

  test('rejects weak passwords during reset without calling api.auth.resetPassword', async () => {
    api.auth.forgotPassword.mockResolvedValueOnce({
      status: 200,
      message: 'Reset instructions sent.'
    });

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText('auth.forgotPassword'));
    fireEvent.change(screen.getByPlaceholderText('name@example.com'), {
      target: { value: 'admin@example.com' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'auth.sendResetLink' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Enter token')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Enter token'), {
      target: { value: 'valid-token-123' }
    });

    // 6+ chars lowercase only -> missing uppercase, number, special char
    fireEvent.change(screen.getByPlaceholderText('auth.passwordMin'), {
      target: { value: 'abcdef' }
    });
    fireEvent.change(screen.getByPlaceholderText('auth.reenterPassword'), {
      target: { value: 'abcdef' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'auth.updatePassword' }));
    expect(
      screen.getByText('Password must contain at least one uppercase letter (A-Z)')
    ).toBeInTheDocument();

    // Missing special character
    fireEvent.change(screen.getByPlaceholderText('auth.passwordMin'), {
      target: { value: 'Abcdef1' }
    });
    fireEvent.change(screen.getByPlaceholderText('auth.reenterPassword'), {
      target: { value: 'Abcdef1' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'auth.updatePassword' }));
    expect(
      screen.getByText('Password must contain at least one special character (!@#$%^&*...)')
    ).toBeInTheDocument();

    expect(api.auth.resetPassword).not.toHaveBeenCalled();
  });
});
