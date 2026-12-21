const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ROLES,
  normalizeRole,
  isLearnerRole,
  isAdminRole,
  hasPermission
} = require('./roles');

test('isLearnerRole handles canonical, alias, numeric, and mixed-case learner roles uniformly', () => {
  for (const val of ['user', 'USER', 'student', 'Student', 'end_user', 'END_USER', 'end user', 'learner', '3', 3]) {
    assert.equal(isLearnerRole(val), true, `Expected isLearnerRole(${val}) to be true`);
    assert.equal(isLearnerRole({ role: val }), true);
    assert.equal(isAdminRole(val), false);
  }
  assert.equal(isLearnerRole({ role_id: 3 }), true);
});

test('isAdminRole handles canonical, alias, numeric, and mixed-case admin roles uniformly', () => {
  for (const val of ['super_admin', 'SuperAdmin', 'admin', 'ADMIN', 'client_admin', 'author_admin', 'Author Admin', 1, 2, 4]) {
    assert.equal(isAdminRole(val), true, `Expected isAdminRole(${val}) to be true`);
    assert.equal(isAdminRole({ role: val }), true);
    assert.equal(isLearnerRole(val), false);
  }
});

test('normalizeRole fails closed to unknown and calls onUnknown for unrecognised values', () => {
  const warned = [];
  assert.equal(normalizeRole('ghost_role', { onUnknown: (r) => warned.push(r) }), 'unknown');
  assert.deepEqual(warned, ['ghost_role']);
  assert.equal(hasPermission('ghost_role', ['ghost_role']), false);
  assert.equal(hasPermission(ROLES.ADMIN, [ROLES.ADMIN]), true);
});
