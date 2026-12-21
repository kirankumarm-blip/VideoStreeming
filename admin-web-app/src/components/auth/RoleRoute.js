import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

/**
 * RoleRoute - Client Navigation Guard
 * 
 * Single Responsibility: Controls UI navigation flow to route users to their
 * appropriate screens using AuthContext's centralized canAccess() permission check.
 * 
 * NOTE: Client roles are for NAVIGATION ONLY. They are not a security barrier.
 * Every privileged backend endpoint re-authorizes the incoming request directly from the
 * server session, returning HTTP 403 Forbidden if permissions are insufficient.
 * 
 * If a user lacks permissions -> redirects to /unauthorized (403 Forbidden).
 */
const RoleRoute = ({ children, allowedRoles }) => {
  const { canAccess, isLoading } = useAuth();
  if (isLoading) {
    return (
      <output
        data-testid="role-verifying"
        style={{ display: 'block', padding: '40px', textAlign: 'center', color: 'var(--text-secondary, #94a3b8)' }}
      >
        Verifying session...
      </output>
    );
  }

  const isAllowed = canAccess(allowedRoles);

  if (!isAllowed) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
};

export default RoleRoute;
