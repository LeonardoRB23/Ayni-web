export function permissions(user) {
  const superAdmin = user?.rol === 'SUPER_ADMIN';
  const orgAdmin = user?.rol === 'ADMIN_ORG';
  const admin = superAdmin || orgAdmin;
  const depot = user?.rol === 'GESTOR_ACOPIO' && user.asignaciones?.some((a) => a.id_acopio);
  const shelter = user?.rol === 'JEFE_ALBERGUE' && user.asignaciones?.some((a) => a.id_albergue);

  // Cada rol ve solo los módulos de su paso en el flujo:
  // super admin (gobernanza y auditoría), admin de organización (personal, sedes, campañas y reunificación),
  // gestor de acopio (donaciones y despachos), jefe de albergue (recepción, entregas y olla común) y
  // empadronador (registro de familias). El backend conserva los permisos de supervisión de los administradores.
  return {
    all: superAdmin,
    superAdmin,
    orgAdmin,
    admin,
    manageEmpadronadores: shelter,
    logistics: depot,
    distribute: shelter,
    directShelterDonation: shelter,
    register: user?.rol === 'EMPADRONADOR',
    campaigns: orgAdmin,
    merge: orgAdmin || shelter,
    monitor: admin,
    audit: superAdmin
  };
}

export const roleLabels = {
  SUPER_ADMIN: 'Super administrador',
  ADMIN_ORG: 'Administrador de organización',
  GESTOR_ACOPIO: 'Gestor de acopio',
  JEFE_ALBERGUE: 'Jefe de albergue',
  EMPADRONADOR: 'Empadronador'
};
