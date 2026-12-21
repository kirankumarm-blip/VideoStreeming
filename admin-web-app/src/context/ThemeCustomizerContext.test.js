import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  ThemeCustomizerProvider,
  useThemeCustomizer,
  DEFAULT_THEME_SETTINGS
} from './ThemeCustomizerContext';

const ThemeHarness = () => {
  const { settings, updateSetting, updatePaletteColor, resetToDefault, setTheme } = useThemeCustomizer();
  return (
    <div>
      <span data-testid="mode-value">{settings.mode}</span>
      <span data-testid="primary-value">{settings.palette.primary}</span>
      <button onClick={() => setTheme('light')}>Set Light</button>
      <button onClick={() => updatePaletteColor('primary', '#ff00aa; } body { display: none;')}>Inject CSS</button>
      <button onClick={() => updatePaletteColor('primary', '#10b981')}>Valid Color</button>
      <button onClick={() => updateSetting('fontFamily', 'Outfit')}>Set Outfit</button>
      <button onClick={resetToDefault}>Reset</button>
    </div>
  );
};

describe('ThemeCustomizerContext (admin-web-app)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('falls back safely when stored theme settings contain malformed JSON', () => {
    localStorage.setItem('theme_customizer_settings', '{bad-json');
    render(
      <ThemeCustomizerProvider>
        <ThemeHarness />
      </ThemeCustomizerProvider>
    );

    expect(screen.getByTestId('mode-value')).toHaveTextContent(DEFAULT_THEME_SETTINGS.mode);
    expect(screen.getByTestId('primary-value')).toHaveTextContent(DEFAULT_THEME_SETTINGS.palette.primary);
  });

  test('sanitizes invalid hex colors against CSS injection and applies valid palette updates', () => {
    render(
      <ThemeCustomizerProvider>
        <ThemeHarness />
      </ThemeCustomizerProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Inject CSS' }));
    expect(document.documentElement.style.getPropertyValue('--accent-primary')).toBe('#2563eb');

    fireEvent.click(screen.getByRole('button', { name: 'Valid Color' }));
    expect(document.documentElement.style.getPropertyValue('--accent-primary')).toBe('#10b981');

    fireEvent.click(screen.getByRole('button', { name: 'Set Light' }));
    expect(screen.getByTestId('mode-value')).toHaveTextContent('light');

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByTestId('primary-value')).toHaveTextContent(DEFAULT_THEME_SETTINGS.palette.primary);
  });

  test('throws when useThemeCustomizer is used outside ThemeCustomizerProvider', () => {
    const consoleErr = jest.spyOn(console, 'error').mockImplementation(() => {});
    const BadConsumer = () => {
      useThemeCustomizer();
      return null;
    };

    expect(() => render(<BadConsumer />)).toThrow(
      'useThemeCustomizer must be used within ThemeCustomizerProvider'
    );
    consoleErr.mockRestore();
  });
});
