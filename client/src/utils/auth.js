export function dashboardPath(role) {
  if (role === 'farmer') return '/dashboard/farmer';
  if (role === 'operator') return '/dashboard/operator';
  if (role === 'super_admin') return '/dashboard/super-admin';
  return '/login';
}
