export function permissions(user) {
  const superAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user?.rol);
  const orgAdmin = user?.rol === 'ADMIN_ORG';
  const admin = superAdmin || orgAdmin;
  const depot = user?.rol === 'GESTOR_ACOPIO' && user.asignaciones?.some((a) => a.id_acopio);
  const shelter = user?.rol === 'JEFE_ALBERGUE' && user.asignaciones?.some((a) => a.id_albergue);

  return {
    all: superAdmin,
    superAdmin,
    orgAdmin,
    admin,
    logistics: admin || depot,
    distribute: admin || shelter,
    directShelterDonation: admin || shelter,
    register: admin || user?.rol === 'EMPADRONADOR',
    merge: admin || user?.rol === 'COORDINADOR',
    monitor: admin || user?.rol === 'COORDINADOR',
    audit: superAdmin
  };
}

export const roleLabels = {
  SUPER_ADMIN: 'Super Administrador (Gobernanza Ayni)',
  ADMIN_ORG: 'Administrador de Organización',
  ADMIN: 'Administrador General & Auditor COEN',
  COORDINADOR: 'Coordinador Zonal de Emergencia',
  EMPADRONADOR: 'Empadronador de Campo',
  GESTOR_ACOPIO: 'Gestor de Centro de Acopio',
  JEFE_ALBERGUE: 'Jefe de Operaciones de Albergue'
};
