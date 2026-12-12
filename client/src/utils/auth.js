const roleLabels = {
  farmer: 'Farmer',
  operator: 'Operator',
  super_admin: 'Admin',
};

export function dashboardPath(role) {
  if (role === 'farmer') return '/dashboard/farmer';
  if (role === 'operator') return '/dashboard/operator';
  if (role === 'super_admin') return '/dashboard/super-admin';
  return '/login';
}

export function roleMismatchMessage(actualRole, selectedRole) {
  if (actualRole === selectedRole) return null;

  const actualLabel = roleLabels[actualRole] || 'another role';
  const selectedLabel = roleLabels[selectedRole] || 'the selected role';
  return `You selected ${selectedLabel}, but this account is registered as ${actualLabel}. Select ${actualLabel} and try again.`;
}
