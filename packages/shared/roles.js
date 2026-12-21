/**
 * Canonical Role Registry and RBAC Utilities shared across all XLURN portals.
 *
 * Single source of truth for role identifiers, numeric/string alias normalization,
 * and learner vs administrative role predicates.
 *
 * SECURITY ARCHITECTURE NOTE:
 * Client-side role helpers govern UI/navigation and cross-portal session isolation only.
 * Server endpoints re-verify identity and authorization from signed tokens/cookies.
 */

const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  AUTHOR_ADMIN: 'author_admin',
  USER: 'user'
});

const ROLE_LABELS = Object.freeze({
  [ROLES.SUPER_ADMIN]: 'Super Administrator',
  [ROLES.ADMIN]: 'Administrator',
  [ROLES.AUTHOR_ADMIN]: 'Author Administrator',
  [ROLES.USER]: 'Learner / End User'
});

// Single central lookup map for all recognised numeric and string role aliases (lowercase keys)
const ROLE_ALIAS_MAP = Object.freeze({
  '1': ROLES.SUPER_ADMIN,
  super_admin: ROLES.SUPER_ADMIN,
  superadmin: ROLES.SUPER_ADMIN,
  'super admin': ROLES.SUPER_ADMIN,

  '4': ROLES.AUTHOR_ADMIN,
  author_admin: ROLES.AUTHOR_ADMIN,
  authoradmin: ROLES.AUTHOR_ADMIN,
  'author admin': ROLES.AUTHOR_ADMIN,

  '2': ROLES.ADMIN,
  admin: ROLES.ADMIN,
  client_admin: ROLES.ADMIN,
  clientadmin: ROLES.ADMIN,
  'client admin': ROLES.ADMIN,

  '3': ROLES.USER,
  user: ROLES.USER,
  student: ROLES.USER,
  learner: ROLES.USER,
  end_user: ROLES.USER,
  enduser: ROLES.USER,
  'end user': ROLES.USER
});

const ADMIN_ROLES = new Set([
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
  ROLES.AUTHOR_ADMIN
]);

const LEARNER_ROLES = new Set([ROLES.USER]);

/**
 * Normalizes a raw role identifier or user object into a canonical ROLES value.
 * Unrecognised roles resolve to 'unknown' (fail-closed default-deny).
 */
const normalizeRole = (roleOrUser, options = {}) => {
  if (!roleOrUser) return 'unknown';

  const rawRole =
    typeof roleOrUser === 'object'
      ? (roleOrUser.role ?? roleOrUser.role_id)
      : roleOrUser;

  const normalizedKey = String(rawRole ?? '').trim().toLowerCase();
  if (!normalizedKey) return 'unknown';

  if (Object.hasOwn(ROLE_ALIAS_MAP, normalizedKey)) {
    return ROLE_ALIAS_MAP[normalizedKey];
  }

  if (typeof options.onUnknown === 'function') {
    options.onUnknown(normalizedKey);
  }
  return 'unknown';
};

/**
 * Returns true when the given role or user object maps to a canonical learner role.
 */
const isLearnerRole = (roleOrUser, options) =>
  LEARNER_ROLES.has(normalizeRole(roleOrUser, options));

/**
 * Returns true when the given role or user object maps to a canonical admin role.
 */
const isAdminRole = (roleOrUser, options) =>
  ADMIN_ROLES.has(normalizeRole(roleOrUser, options));

/**
 * Default-deny permission check for admin routes against allowedRoles.
 */
const hasPermission = (userOrRole, allowedRoles = [], options = {}) => {
  if (!userOrRole || !Array.isArray(allowedRoles) || allowedRoles.length === 0) {
    return false;
  }

  const normalizedUserRole = normalizeRole(userOrRole, options);
  if (!ADMIN_ROLES.has(normalizedUserRole)) {
    return false;
  }

  const normalizedAllowed = allowedRoles
    .map((r) => normalizeRole(r, options))
    .filter((r) => ADMIN_ROLES.has(r));

  if (normalizedAllowed.length === 0) {
    return false;
  }

  if (normalizedUserRole === ROLES.SUPER_ADMIN) {
    return true;
  }

  return normalizedAllowed.includes(normalizedUserRole);
};

module.exports = {
  ROLES,
  ROLE_LABELS,
  ROLE_ALIAS_MAP,
  ADMIN_ROLES,
  LEARNER_ROLES,
  normalizeRole,
  isLearnerRole,
  isAdminRole,
  hasPermission
};
