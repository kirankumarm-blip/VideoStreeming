import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AdminPermissionsSection, buildDefaultPermissionsMatrix } from './SuperAdminManagementSections';
import { api, setSessionData } from '../../services/api';

describe('AdminPermissionsSection & vd_permissions persistence', () => {
  const originalFetch = global.fetch;
  const prevApiBase = process.env.REACT_APP_API_BASE_URL;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    process.env.REACT_APP_API_BASE_URL = 'http://localhost:5000/api';
    jest.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    if (prevApiBase === undefined) {
      delete process.env.REACT_APP_API_BASE_URL;
    } else {
      process.env.REACT_APP_API_BASE_URL = prevApiBase;
    }
    localStorage.clear();
    sessionStorage.clear();
  });

  test('loads permissions from backend, tracks checkbox changes in state, and shows success only after save confirms', async () => {
    const serverMatrix = buildDefaultPermissionsMatrix();
    serverMatrix.user.moderator = true;

    let resolveSave;
    const savePromise = new Promise((resolve) => {
      resolveSave = resolve;
    });

    const mockApi = {
      permissions: {
        getMatrix: jest.fn().mockResolvedValue({ success: true, permissions: serverMatrix }),
        updateMatrix: jest.fn().mockReturnValue(savePromise)
      }
    };
    const showSuccess = jest.fn();
    const showError = jest.fn();

    render(<AdminPermissionsSection api={mockApi} showSuccess={showSuccess} showError={showError} />);

    const userModeratorCheckbox = await screen.findByLabelText('User Management - moderator');
    await waitFor(() => expect(userModeratorCheckbox).not.toBeDisabled());

    expect(mockApi.permissions.getMatrix).toHaveBeenCalledTimes(1);
    expect(userModeratorCheckbox).toBeChecked();
    expect(screen.getAllByRole('checkbox')).toHaveLength(25);

    const settingsModeratorCheckbox = screen.getByLabelText('Platform Settings - moderator');
    expect(settingsModeratorCheckbox).not.toBeChecked();
    fireEvent.click(settingsModeratorCheckbox);
    expect(settingsModeratorCheckbox).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    expect(mockApi.permissions.updateMatrix).toHaveBeenCalledTimes(1);
    const savedPayload = mockApi.permissions.updateMatrix.mock.calls[0][0];
    expect(savedPayload.user.moderator).toBe(true);
    expect(savedPayload.settings.moderator).toBe(true);

    // Must not show success before backend confirms
    expect(showSuccess).not.toHaveBeenCalled();

    resolveSave({ success: true, message: 'Permissions matrix updated successfully!', permissions: savedPayload });

    await waitFor(() => {
      expect(showSuccess).toHaveBeenCalledWith('Permissions matrix updated successfully!');
    });
    expect(showError).not.toHaveBeenCalled();
  });

  test('calls showError and does not show success when save fails', async () => {
    const mockApi = {
      permissions: {
        getMatrix: jest.fn().mockResolvedValue({ success: true, permissions: buildDefaultPermissionsMatrix() }),
        updateMatrix: jest.fn().mockRejectedValue(new Error('Permission update failed on server'))
      }
    };
    const showSuccess = jest.fn();
    const showError = jest.fn();

    render(<AdminPermissionsSection api={mockApi} showSuccess={showSuccess} showError={showError} />);

    const checkbox = await screen.findByLabelText('User Management - moderator');
    await waitFor(() => expect(checkbox).not.toBeDisabled());

    fireEvent.click(checkbox);
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith('Permission update failed on server');
    });
    expect(showSuccess).not.toHaveBeenCalled();
  });

  test('api.permissions calls /vd_permissions with expected payload', async () => {
    setSessionData({ id: 'sa1', role: 'super_admin' }, Date.now() + 3600_000, {
      accessToken: 'sa-acc',
      refreshToken: 'sa-ref'
    });

    const matrix = buildDefaultPermissionsMatrix();
    matrix.settings.support_admin = true;

    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ success: true, message: 'Permissions matrix updated successfully!', permissions: matrix })
      })
    );

    const res = await api.permissions.updateMatrix(matrix);

    expect(res.success).toBe(true);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    const [calledUrl, fetchOpts] = global.fetch.mock.calls[0];
    expect(calledUrl).toMatch(/\/vd_permissions$/);
    expect(JSON.parse(fetchOpts.body)).toEqual({
      formstep: 'updatePermissions',
      formStep: 'updatePermissions',
      permissions: matrix
    });
  });
});
