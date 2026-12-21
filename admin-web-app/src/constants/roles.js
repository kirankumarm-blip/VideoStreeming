/**
 * roles.js - Centralized Role Constants and RBAC Utilities
 * 
 * SECURITY ARCHITECTURE NOTE:
 * Client-side role checks serve STRICTLY as UI / navigation hints (e.g., hiding or
 * showing menu items, choosing the initial dashboard route). They are NOT a security boundary.
 * All access control is enforced on the server: every privileged endpoint re-authorizes
 * the request using the cryptographically signed session token / cookie and database record.
 */

import {
  normalizeRole as normalizeSharedRole,
  hasPermission as checkSharedPermission
} from '@xlurn/shared/roles';
import logger from '../utils/logger';

export { ROLES, ROLE_LABELS, isLearnerRole, isAdminRole } from '@xlurn/shared/roles';

const warnUnrecognisedRole = (unknownRole) => {
  logger.warn('Unrecognised role:', unknownRole);
};

/**
 * Normalizes raw role identifiers (numeric or string) into canonical ROLES.
 * Any unrecognised or misspelled role logs a warning and resolves to 'unknown'.
 * @param {string|number|object} roleOrUser
 * @returns {string} One of ROLES.* or 'unknown'
 */
export const normalizeRole = (roleOrUser) =>
  normalizeSharedRole(roleOrUser, { onUnknown: warnUnrecognisedRole });

/**
 * Checks whether a given role is allowed to access an array of permitted roles.
 * Follows a strict default-deny approach: unknown or non-admin roles are always denied,
 * and unrecognised entries in allowedRoles are never treated as valid permissions.
 *
 * @param {string|number|object} userOrRole - The user's role or user object
 * @param {string[]} allowedRoles - Array of permitted roles
 * @returns {boolean}
 */
export const hasPermission = (userOrRole, allowedRoles = []) =>
  checkSharedPermission(userOrRole, allowedRoles, { onUnknown: warnUnrecognisedRole });
