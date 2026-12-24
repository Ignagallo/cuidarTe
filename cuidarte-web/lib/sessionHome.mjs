const routes = {admin:'/admin', superadmin:'/admin', profesional:'/profesional', cliente:'/cliente'};

export function sessionHome(user) {
  if (!user || !Object.hasOwn(routes, user.rol)) return '/login';
  return user.requiereCambioPassword ? '/cambiar-password' : routes[user.rol];
}
