import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Signup from './Signup';
import { api } from '../services/api';

jest.mock('../components/Background3D', () => () => <div data-testid="bg-3d" />);
jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    theme: 'dark',
    setTheme: jest.fn()
  })
}));
jest.mock('../context/LanguageContext', () => ({
  useLanguage: () => ({
    t: (key, fallback) => fallback || key,
    language: 'en',
    setLanguage: jest.fn()
  })
}));
jest.mock('../components/PremiumSelect', () => ({ options = [], value, onChange, placeholder }) => (
  <select
    aria-label="Gender"
    value={value}
    onChange={onChange}
  >
    <option value="">{placeholder}</option>
    {options.map((opt) => (
      <option key={opt.id || opt.name} value={opt.id || opt.name}>
        {opt.name || opt.label}
      </option>
    ))}
  </select>
));
jest.mock('../components/PremiumDatePicker', () => ({ value, onChange, placeholder }) => (
  <input
    aria-label="Date of Birth"
    type="text"
    placeholder={placeholder}
    value={value}
    onChange={onChange}
  />
));

describe('Signup Legal Consent Checkboxes and Payload Verification', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    localStorage.clear();
    jest.spyOn(api.auth, 'getGenders').mockResolvedValue([
      { id: 1, name: 'Male' },
      { id: 2, name: 'Female' }
    ]);
  });

  const renderSignup = () =>
    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>
    );

  const fillValidSignupFields = async () => {
    fireEvent.change(screen.getByPlaceholderText('Enter first name'), { target: { value: 'Kiran' } });
    fireEvent.change(screen.getByPlaceholderText('Enter last name'), { target: { value: 'Kumar' } });
    expect(await screen.findByRole('option', { name: 'Male' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Gender'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Date of Birth'), { target: { value: '1998-05-15' } });
    fireEvent.change(screen.getByPlaceholderText('auth.enterEmail'), { target: { value: 'kiran@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Enter phone number'), { target: { value: '9876543210' } });
    fireEvent.change(screen.getByPlaceholderText('auth.passwordMin'), { target: { value: 'StrongPass@1' } });
    fireEvent.change(screen.getByPlaceholderText('auth.reenterPassword'), { target: { value: 'StrongPass@1' } });
  };

  test('renders both required controlled consent checkboxes below legal notice and gates submit button', async () => {
    renderSignup();

    expect(screen.getByText(/By creating an account, you agree to XLURN's Terms of Service/i)).toBeInTheDocument();

    const termsCheckbox = screen.getByRole('checkbox', { name: /Terms of Service/i });
    const privacyCheckbox = screen.getByRole('checkbox', { name: /Privacy Policy/i });
    const submitBtn = screen.getByRole('button', { name: 'auth.signUp' });

    expect(termsCheckbox).toBeRequired();
    expect(privacyCheckbox).toBeRequired();
    expect(termsCheckbox).not.toBeChecked();
    expect(privacyCheckbox).not.toBeChecked();
    expect(submitBtn).toBeDisabled();

    // Checking only one checkbox keeps submit button disabled
    fireEvent.click(termsCheckbox);
    expect(termsCheckbox).toBeChecked();
    expect(submitBtn).toBeDisabled();

    // Checking both enables submit button
    fireEvent.click(privacyCheckbox);
    expect(privacyCheckbox).toBeChecked();
    expect(submitBtn).toBeEnabled();
  });

  test('blocks submission and shows error if form submit handler is invoked without consent checkboxes', async () => {
    const signupSpy = jest.spyOn(api.auth, 'signup').mockResolvedValue({ message: 'ok' });
    renderSignup();

    await fillValidSignupFields();

    const form = screen.getByRole('form', { name: 'Sign up form' });
    fireEvent.submit(form);

    expect(await screen.findByText(/Please agree to XLURN's Terms of Service/i)).toBeInTheDocument();
    expect(signupSpy).not.toHaveBeenCalled();
  });

  test('includes consent flags and ISO acceptance timestamps in signup API payload when both checkboxes are selected', async () => {
    const signupSpy = jest.spyOn(api.auth, 'signup').mockResolvedValue({ message: 'User registered successfully' });
    renderSignup();

    await fillValidSignupFields();

    const termsCheckbox = screen.getByRole('checkbox', { name: /Terms of Service/i });
    const privacyCheckbox = screen.getByRole('checkbox', { name: /Privacy Policy/i });
    const submitBtn = screen.getByRole('button', { name: 'auth.signUp' });

    fireEvent.click(termsCheckbox);
    fireEvent.click(privacyCheckbox);
    expect(submitBtn).toBeEnabled();

    fireEvent.click(submitBtn);

    await waitFor(() => expect(signupSpy).toHaveBeenCalledTimes(1));

    const payload = signupSpy.mock.calls[0][0];
    expect(payload.acceptedTerms).toBe(true);
    expect(payload.acceptedPrivacy).toBe(true);
    expect(payload.accepted_terms).toBe(true);
    expect(payload.accepted_privacy).toBe(true);
    expect(payload.termsAcceptedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(payload.privacyAcceptedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(payload.acceptedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  test('api.auth.signup serializes acceptance consent flags and timestamps in HTTP request body', async () => {
    const originalFetch = global.fetch;
    const mockFetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      text: async () => JSON.stringify({ message: 'User registered successfully' })
    });
    global.fetch = mockFetch;

    try {
      const tsTerms = '2026-12-03T10:55:00.000Z';
      const tsPrivacy = '2026-12-03T10:55:05.000Z';
      await api.auth.signup({
        firstName: 'Kiran',
        lastName: 'Kumar',
        genderId: '1',
        dob: '1998-05-15',
        email: 'kiran@example.com',
        mobile: '9876543210',
        password: 'StrongPass@1',
        type: 'selfSignUp',
        acceptedTerms: true,
        acceptedPrivacy: true,
        termsAcceptedAt: tsTerms,
        privacyAcceptedAt: tsPrivacy,
        acceptedAt: tsPrivacy
      });

      expect(mockFetch).toHaveBeenCalledTimes(1);
      const sentBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(sentBody.accepted_terms).toBe(true);
      expect(sentBody.accepted_privacy).toBe(true);
      expect(sentBody.terms_accepted_at).toBe(tsTerms);
      expect(sentBody.privacy_accepted_at).toBe(tsPrivacy);
      expect(sentBody.accepted_at).toBe(tsPrivacy);
    } finally {
      global.fetch = originalFetch;
    }
  });
});
