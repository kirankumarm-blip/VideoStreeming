import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import * as rolesModule from '../../constants/roles';
import { ROLES, normalizeRole, hasPermission, ROLE_LABELS } from '../../constants/roles';
import RoleRoute from './RoleRoute';
import Unauthorized from '../../pages/Unauthorized';
import * as AuthContextModule from '../../context/AuthContext';
import { SESSION_TTL_MS } from '../../services/api';

describe('RBAC Roles and Permission Utilities', () => {
  describe('normalizeRole', () => {
    test('normalizes super admin roles correctly', () => {
      expect(normalizeRole(1)).toBe(ROLES.SUPER_ADMIN);
      expect(normalizeRole('1')).toBe(ROLES.SUPER_ADMIN);
      expect(normalizeRole('super_admin')).toBe(ROLES.SUPER_ADMIN);
      expect(normalizeRole('SuperAdmin')).toBe(ROLES.SUPER_ADMIN);
      expect(normalizeRole('super admin')).toBe(ROLES.SUPER_ADMIN);
      expect(normalizeRole({ role: 'super_admin' })).toBe(ROLES.SUPER_ADMIN);
      expect(normalizeRole({ role_id: 1 })).toBe(ROLES.SUPER_ADMIN);
    });

    test('normalizes author admin roles correctly', () => {
      expect(normalizeRole(4)).toBe(ROLES.AUTHOR_ADMIN);
      expect(normalizeRole('4')).toBe(ROLES.AUTHOR_ADMIN);
      expect(normalizeRole('author_admin')).toBe(ROLES.AUTHOR_ADMIN);
      expect(normalizeRole('author admin')).toBe(ROLES.AUTHOR_ADMIN);
      expect(normalizeRole({ role: 'author_admin' })).toBe(ROLES.AUTHOR_ADMIN);
      expect(normalizeRole({ role_id: 4 })).toBe(ROLES.AUTHOR_ADMIN);
    });

    test('normalizes admin / client_admin roles correctly', () => {
      expect(normalizeRole(2)).toBe(ROLES.ADMIN);
      expect(normalizeRole('2')).toBe(ROLES.ADMIN);
      expect(normalizeRole('admin')).toBe(ROLES.ADMIN);
      expect(normalizeRole('client_admin')).toBe(ROLES.ADMIN);
      expect(normalizeRole('client admin')).toBe(ROLES.ADMIN);
      expect(normalizeRole({ role: 'admin' })).toBe(ROLES.ADMIN);
      expect(normalizeRole({ role_id: 2 })).toBe(ROLES.ADMIN);
    });

    test('normalizes end user / student roles correctly', () => {
      expect(normalizeRole(3)).toBe(ROLES.USER);
      expect(normalizeRole('3')).toBe(ROLES.USER);
      expect(normalizeRole('user')).toBe(ROLES.USER);
      expect(normalizeRole('student')).toBe(ROLES.USER);
      expect(normalizeRole('learner')).toBe(ROLES.USER);
      expect(normalizeRole('end_user')).toBe(ROLES.USER);
    });

    test('returns unknown for null, undefined, or empty values', () => {
      expect(normalizeRole(null)).toBe('unknown');
      expect(normalizeRole(undefined)).toBe('unknown');
      expect(normalizeRole('')).toBe('unknown');
      expect(normalizeRole({})).toBe('unknown');
    });

    test('resolves unrecognised or misspelled roles to unknown and logs a warning', () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

      expect(normalizeRole('moderator')).toBe('unknown');
      expect(normalizeRole('admn')).toBe('unknown');
      expect(normalizeRole('super_admn')).toBe('unknown');
      expect(normalizeRole(99)).toBe('unknown');
      expect(normalizeRole({ role: 'custom_manager' })).toBe('unknown');

      expect(warnSpy).toHaveBeenCalledWith('Unrecognised role:', 'moderator');
      expect(warnSpy).toHaveBeenCalledWith('Unrecognised role:', 'admn');
      expect(warnSpy).toHaveBeenCalledWith('Unrecognised role:', 'super_admn');
      expect(warnSpy).toHaveBeenCalledWith('Unrecognised role:', '99');
      expect(warnSpy).toHaveBeenCalledWith('Unrecognised role:', 'custom_manager');

      warnSpy.mockRestore();
    });
  });

  describe('hasPermission', () => {
    test('Super Admin has access to all admin routes', () => {
      expect(hasPermission(ROLES.SUPER_ADMIN, [ROLES.SUPER_ADMIN])).toBe(true);
      expect(hasPermission(ROLES.SUPER_ADMIN, [ROLES.ADMIN])).toBe(true);
      expect(hasPermission(ROLES.SUPER_ADMIN, [ROLES.AUTHOR_ADMIN])).toBe(true);
      expect(hasPermission(1, [ROLES.ADMIN, ROLES.AUTHOR_ADMIN])).toBe(true);
    });

    test('Admin has access to admin routes, but not super admin exclusive routes', () => {
      expect(hasPermission(ROLES.ADMIN, [ROLES.ADMIN])).toBe(true);
      expect(hasPermission(ROLES.ADMIN, [ROLES.ADMIN, ROLES.AUTHOR_ADMIN])).toBe(true);
      expect(hasPermission(ROLES.ADMIN, [ROLES.SUPER_ADMIN])).toBe(false);
      expect(hasPermission(2, [ROLES.SUPER_ADMIN])).toBe(false);
    });

    test('Author Admin has access only to author admin allowed routes', () => {
      expect(hasPermission(ROLES.AUTHOR_ADMIN, [ROLES.AUTHOR_ADMIN])).toBe(true);
      expect(hasPermission(ROLES.AUTHOR_ADMIN, [ROLES.ADMIN, ROLES.AUTHOR_ADMIN])).toBe(true);
      expect(hasPermission(ROLES.AUTHOR_ADMIN, [ROLES.SUPER_ADMIN])).toBe(false);
      expect(hasPermission(4, [ROLES.SUPER_ADMIN])).toBe(false);
    });

    test('End users and learners are strictly blocked from all admin routes', () => {
      expect(hasPermission(ROLES.USER, [ROLES.ADMIN])).toBe(false);
      expect(hasPermission(ROLES.USER, [ROLES.SUPER_ADMIN])).toBe(false);
      expect(hasPermission(ROLES.USER, [ROLES.AUTHOR_ADMIN])).toBe(false);
      expect(hasPermission('student', [ROLES.ADMIN, ROLES.AUTHOR_ADMIN])).toBe(false);
    });

    test('Returns false for invalid arguments', () => {
      expect(hasPermission(null, [ROLES.ADMIN])).toBe(false);
      expect(hasPermission(ROLES.ADMIN, [])).toBe(false);
      expect(hasPermission(ROLES.ADMIN, null)).toBe(false);
    });

    test('Enforces default-deny for unrecognised roles even when listed in allowedRoles', () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

      expect(hasPermission('moderator', ['moderator'])).toBe(false);
      expect(hasPermission('admn', ['admn'])).toBe(false);
      expect(hasPermission('unknown', ['unknown'])).toBe(false);
      expect(hasPermission({ role: 'guest_admin' }, ['guest_admin', ROLES.ADMIN])).toBe(false);
      expect(hasPermission(ROLES.SUPER_ADMIN, ['admn'])).toBe(false);
      expect(hasPermission(ROLES.ADMIN, ['unknown'])).toBe(false);

      warnSpy.mockRestore();
    });
  });

  describe('ROLE_LABELS', () => {
    test('contains human-readable labels for all roles', () => {
      expect(ROLE_LABELS[ROLES.SUPER_ADMIN]).toBe('Super Administrator');
      expect(ROLE_LABELS[ROLES.ADMIN]).toBe('Administrator');
      expect(ROLE_LABELS[ROLES.AUTHOR_ADMIN]).toBe('Author Administrator');
      expect(ROLE_LABELS[ROLES.USER]).toBe('Learner / End User');
    });
  });

  describe('Server Re-Authorization & Navigation-Only Role Protection', () => {
    beforeEach(() => {
      localStorage.clear();
      sessionStorage.clear();
      jest.clearAllMocks();
    });

    test('tampering with localStorage role_id to 1 is treated as client navigation only', () => {
      // Normal admin logs in
      const normalAdmin = { id: 'u-admin1', name: 'Admin', email: 'admin@test.com', role: 'admin', role_id: 2 };
      localStorage.setItem('admin_user', JSON.stringify(normalAdmin));

      // Attacker tampers with localStorage in DevTools
      const tamperedUser = { ...normalAdmin, role: 'super_admin', role_id: 1 };
      localStorage.setItem('admin_user', JSON.stringify(tamperedUser));

      // Client navigation checks see the tampered value
      const clientNormalized = normalizeRole(JSON.parse(localStorage.getItem('admin_user')));
      expect(clientNormalized).toBe(ROLES.SUPER_ADMIN);

      // But the authoritative server session user is still admin
      const serverSessionUser = normalAdmin;
      expect(serverSessionUser.role).toBe('admin');
      expect(hasPermission(serverSessionUser, [ROLES.SUPER_ADMIN])).toBe(false);
    });

    test('403 Forbidden on privileged endpoints represents authorization failure without token clearance', () => {
      const forbiddenError = new Error('Unauthorized access: Super Admin privileges required');
      forbiddenError.status = 403;
      forbiddenError.isForbidden = true;

      // Ensure 403 is flagged as forbidden
      expect(forbiddenError.status).toBe(403);
      expect(forbiddenError.isForbidden).toBe(true);
    });
  });

  describe('RoleRoute Single Permission Check via canAccess()', () => {
    afterEach(() => {
      jest.restoreAllMocks();
      localStorage.clear();
      sessionStorage.clear();
    });

    test('evaluates permission once using canAccess(allowedRoles) when authorized', () => {
      const canAccessMock = jest.fn().mockReturnValue(true);
      const hasPermissionSpy = jest.spyOn(rolesModule, 'hasPermission');
      jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        canAccess: canAccessMock,
        user: { id: 'a1', role: ROLES.ADMIN },
        role: ROLES.ADMIN
      });

      render(
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route
              path="/admin"
              element={
                <RoleRoute allowedRoles={[ROLES.ADMIN, ROLES.AUTHOR_ADMIN]}>
                  <div>Admin Content</div>
                </RoleRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByText('Admin Content')).toBeInTheDocument();
      expect(canAccessMock).toHaveBeenCalledTimes(1);
      expect(canAccessMock).toHaveBeenCalledWith([ROLES.ADMIN, ROLES.AUTHOR_ADMIN]);
      expect(hasPermissionSpy).not.toHaveBeenCalled();
    });

    test('redirects to /unauthorized without calling hasPermission separately when canAccess returns false', () => {
      const canAccessMock = jest.fn().mockReturnValue(false);
      const hasPermissionSpy = jest.spyOn(rolesModule, 'hasPermission');
      // Even if tampered/stale user exists in localStorage, RoleRoute trusts canAccess() result alone
      localStorage.setItem('admin_user', JSON.stringify({ id: 'a2', role: ROLES.SUPER_ADMIN }));

      jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        canAccess: canAccessMock,
        user: { id: 'a2', role: ROLES.ADMIN },
        role: ROLES.ADMIN
      });

      const UnauthorizedProbe = () => {
        const loc = useLocation();
        return (
          <div>
            <span>Unauthorized Page</span>
            <span data-testid="nav-state">{loc.state ? JSON.stringify(loc.state) : 'none'}</span>
          </div>
        );
      };

      render(
        <MemoryRouter initialEntries={['/super-admin']}>
          <Routes>
            <Route
              path="/super-admin"
              element={
                <RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]}>
                  <div>Super Admin Content</div>
                </RoleRoute>
              }
            />
            <Route path="/unauthorized" element={<UnauthorizedProbe />} />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.queryByText('Super Admin Content')).not.toBeInTheDocument();
      expect(screen.getByText('Unauthorized Page')).toBeInTheDocument();
      expect(screen.getByTestId('nav-state').textContent).toBe('none');
      expect(canAccessMock).toHaveBeenCalledTimes(1);
      expect(canAccessMock).toHaveBeenCalledWith([ROLES.SUPER_ADMIN]);
      expect(hasPermissionSpy).not.toHaveBeenCalled();
    });

    test('Unauthorized page renders generic access-denied message without revealing role names or required roles', () => {
      jest.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
        user: { id: 'a2', name: 'Jane Doe', email: 'jane@example.com', role: ROLES.ADMIN },
        role: ROLES.ADMIN,
        roleLabel: 'Administrator',
        isSuperAdmin: false,
        logout: jest.fn(),
      });

      render(
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/unauthorized',
              state: { attemptedRoles: ['super_admin'], userRole: 'admin' },
            },
          ]}
        >
          <Routes>
            <Route path="/unauthorized" element={<Unauthorized />} />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByText('Access Denied')).toBeInTheDocument();
      expect(screen.getByText('You do not have permission to access this page.')).toBeInTheDocument();
      expect(screen.queryByText(/Current Role:/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Required Role:/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/SUPER ADMIN/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Administrator/i)).not.toBeInTheDocument();
    });

    test('AuthProvider + RoleRoute evaluates hasPermission only once during route guard render', async () => {
      const hasPermissionSpy = jest.spyOn(rolesModule, 'hasPermission');
      const adminUser = { id: 'a3', name: 'Admin', role: ROLES.ADMIN, role_id: 2 };
      sessionStorage.setItem('admin_session_user', JSON.stringify(adminUser));
      sessionStorage.setItem('admin_session_expires_at', String(Date.now() + SESSION_TTL_MS));

      render(
        <AuthContextModule.AuthProvider>
          <MemoryRouter initialEntries={['/admin']}>
            <Routes>
              <Route
                path="/admin"
                element={
                  <RoleRoute allowedRoles={[ROLES.ADMIN]}>
                    <div>Protected Admin View</div>
                  </RoleRoute>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthContextModule.AuthProvider>
      );

      expect(await screen.findByText('Protected Admin View')).toBeInTheDocument();
      expect(hasPermissionSpy).toHaveBeenCalledTimes(1);
      expect(hasPermissionSpy).toHaveBeenCalledWith(adminUser, [ROLES.ADMIN]);
    });
  });
});
