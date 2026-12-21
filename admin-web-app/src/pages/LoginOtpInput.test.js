import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { SixDigitOtpInput } from './Login';

const OtpHarness = ({ initialValue = '', disabled = false, onChangeSpy = jest.fn() }) => {
  const [otp, setOtp] = useState(initialValue);
  return (
    <SixDigitOtpInput
      value={otp}
      disabled={disabled}
      onChange={(next) => {
        setOtp(next);
        onChangeSpy(next);
      }}
    />
  );
};

describe('SixDigitOtpInput Accessibility, Keys, and Focus Behavior', () => {
  test('renders 6 accessible digit inputs with distinct aria-labels', () => {
    render(<OtpHarness />);
    expect(screen.getByRole('group', { name: '6-digit verification code' })).toBeInTheDocument();

    for (let slot = 1; slot <= 6; slot++) {
      const input = screen.getByLabelText(`OTP digit ${slot} of 6`);
      expect(input).toBeInTheDocument();
      expect(input).toHaveAttribute('inputMode', 'numeric');
    }
  });

  test('advances focus across input refs on typing and supports ArrowLeft/ArrowRight navigation', () => {
    const onChangeSpy = jest.fn();
    render(<OtpHarness onChangeSpy={onChangeSpy} />);

    const slot1 = screen.getByLabelText('OTP digit 1 of 6');
    const slot2 = screen.getByLabelText('OTP digit 2 of 6');
    const slot3 = screen.getByLabelText('OTP digit 3 of 6');

    slot1.focus();
    fireEvent.change(slot1, { target: { value: '4' } });
    expect(onChangeSpy).toHaveBeenLastCalledWith('4');
    expect(slot2).toHaveFocus();

    fireEvent.change(slot2, { target: { value: '8' } });
    expect(onChangeSpy).toHaveBeenLastCalledWith('48');
    expect(slot3).toHaveFocus();

    fireEvent.keyDown(slot3, { key: 'ArrowLeft' });
    expect(slot2).toHaveFocus();

    fireEvent.keyDown(slot2, { key: 'ArrowRight' });
    expect(slot3).toHaveFocus();
  });

  test('handles 6-digit paste across all 6 OTP positions', () => {
    const onChangeSpy = jest.fn();
    render(<OtpHarness onChangeSpy={onChangeSpy} />);

    const group = screen.getByRole('group', { name: '6-digit verification code' });
    const slot5 = screen.getByLabelText('OTP digit 5 of 6');
    const slot6 = screen.getByLabelText('OTP digit 6 of 6');

    fireEvent.paste(group, {
      clipboardData: { getData: () => '123456' }
    });

    expect(onChangeSpy).toHaveBeenCalledWith('123456');
    expect(slot5).toHaveFocus();
    expect(screen.getByLabelText('OTP digit 1 of 6').value).toBe('1');
    expect(slot6.value).toBe('6');
  });
});
