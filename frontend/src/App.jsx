import React, { useEffect, useState } from 'react';
import {
  Database,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Truck
} from 'lucide-react';
import AdminView from './components/AdminView';
import AtencionHumanitariaView from './components/AtencionHumanitariaView';
import AuditoriaForenseView from './components/AuditoriaForenseView';
import ChangePassword from './components/ChangePassword';
import DashboardCoen from './components/DashboardCoen';
import DepotDashboard from './components/DepotDashboard';
import LandingView from './components/LandingView';
import LoginView from './components/LoginView';
import LogisticaMacroView from './components/LogisticaMacroView';
import PublicDonorPortal from './components/PublicDonorPortal';
import PublicTrace from './components/PublicTrace';
import RequestAccessView from './components/RequestAccessView';
import { AppWorkspaceSkeleton } from './components/Skeleton';
import Tooltip from './components/Tooltip';
import { api } from './services/api';
import { permissions, roleLabels } from './services/permissions';
import { formatInteger } from './utils/format';

function resolvePublicPage() {
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  if (path === '/solicitar-acceso' || hash === '#solicitar-acceso') return 'solicitar-acceso';
  if (path === '/donar' || hash === '#donar') return 'donar';
  if (path === '/acceso' || hash === '#acceso') return 'login';
  if (path === '/transparencia' || hash === '#transparencia') return 'transparencia';
  return 'inicio';
}

export default function App() {
  const [publicPage, setPublicPage] = useState(resolvePublicPage);
  const [donorSelection, setDonorSelection] = useState(null);

  const navigatePublic = (page, payload = null) => {
    if (page === 'donar') setDonorSelection(payload || null);
    const urlMap = {
      'solicitar-acceso': '/solicitar-acceso',
      donar: '/donar',
      login: '/#acceso',
      transparencia: '/#transparencia',
      inicio: '/'
    };
    window.history.pushState({}, '', urlMap[page] || '/');
    setPublicPage(page);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    const updatePage = () => {
      setPublicPage(resolvePublicPage());
      if (['#acceso', '#inicio', ''].includes(window.location.hash)) window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', updatePage);
    window.addEventListener('popstate', updatePage);
    return () => {
      window.removeEventListener('hashchange', updatePage);
      window.removeEventListener('popstate', updatePage);
    };
  }, []);

  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('ayni_user');
      return saved ? JSON.parse(saved) : null;
    } catch (_) {
      return null;
    }
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [maestros, setMaestros] = useState(null);
  const [dbHealth, setDbHealth] = useState(null);
  const [pendingOrgsCount, setPendingOrgsCount] = useState(0);
  const [loadError, setLoadError] = useState('');

  const cargarMaestrosYHealth = async () => {
    setLoadError('');
    try {
      const [resHealth, resMaestros, codes] = await Promise.all([
        api.get('/health'),
        api.get('/catalogs/maestros'),
        api.get('/catalogs/codigos')
      ]);
      setDbHealth(resHealth.database);
      setMaestros({ ...resMaestros, codes });

      if (user && permissions(user).superAdmin) {
        api
          .get('/admin/solicitudes-pendientes/count')
          .then((r) => setPendingOrgsCount(Number(r.count || 0)))
          .catch(() => {});
      }
    } catch (error) {
      setLoadError(error.message || 'No se pudieron cargar los datos.');
      if (error.status === 401) {
        localStorage.removeItem('ayni_token');
        localStorage.removeItem('ayni_user');
        setUser(null);
      }
    }
  };

  useEffect(() => {
    if (user && !user.requiere_cambio_clave) {
      cargarMaestrosYHealth();
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const access = permissions(user);
    setActiveTab(
      access.superAdmin
        ? 'admin'
        : access.orgAdmin
        ? 'admin'
        : access.logistics
        ? 'logistica'
        : access.register || access.distribute || access.merge
        ? 'atencion'
        : 'dashboard'
    );
  }, [user?.id_usuario, user?.rol]);

  useEffect(() => {
    if (!localStorage.getItem('ayni_token')) return;
    api
      .get('/auth/me')
      .then((res) => {
        setUser(res.user);
        localStorage.setItem('ayni_user', JSON.stringify(res.user));
      })
      .catch(() => {
        localStorage.removeItem('ayni_token');
        localStorage.removeItem('ayni_user');
        setUser(null);
      });
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('ayni_token');
    localStorage.removeItem('ayni_user');
    setUser(null);
    setActiveTab('dashboard');
    setMaestros(null);
    setDbHealth(null);
    setPendingOrgsCount(0);
    navigatePublic('inicio');
  };

  if (!user) {
    if (publicPage === 'solicitar-acceso') {
      return <RequestAccessView onNavigate={navigatePublic} />;
    }
    if (publicPage === 'donar') {
      return <PublicDonorPortal onNavigate={navigatePublic} initialSelection={donorSelection} />;
    }
    if (publicPage === 'login') {
      return (
        <LoginView
          onNavigate={navigatePublic}
          onLoginSuccess={(u) => {
            setUser(u);
            window.history.replaceState({}, '', '/');
            window.scrollTo(0, 0);
          }}
        />
      );
    }
    if (publicPage === 'transparencia') {
      return <PublicTrace />;
    }
    return <LandingView onNavigate={navigatePublic} />;
  }

  if (user.requiere_cambio_clave) {
    return <ChangePassword onSuccess={setUser} onLogout={handleLogout} />;
  }

  const access = permissions(user);
  const scopedMaestros = maestros && {
    ...maestros,
    acopios: maestros.acopios.filter(
      (a) =>
        access.superAdmin ||
        (access.orgAdmin && a.id_organizacion === user.id_organizacion) ||
        user.asignaciones?.some((s) => s.id_acopio === a.id_acopio)
    ),
    // Red Humanitaria: lectura global de albergues activos para despachos inter-organización
    albergues: maestros.albergues.filter(
      (a) =>
        access.superAdmin ||
        access.logistics ||
        (access.orgAdmin && a.id_organizacion === user.id_organizacion) ||
        user.asignaciones?.some((s) => s.id_albergue === a.id_albergue) ||
        (user.rol === 'EMPADRONADOR' &&
          !user.asignaciones?.some((s) => s.id_albergue) &&
          a.id_organizacion === user.id_organizacion)
    )
  };

  return (
    <div className="app-shell">
      <aside className={menuOpen ? 'sidebar expanded' : 'sidebar'}>
        <div className="brand-box">
          <div className="brand-logo brand-logo--image">
            <img
              src={`${import.meta.env.BASE_URL}assets/ayni-logo.jpg`}
              alt="Logo Ayni"
              className="brand-logo-img"
            />
          </div>
          <div>
            <div className="brand-title">Ayni-web</div>
            <div className="brand-sub">Plataforma humanitaria</div>
          </div>
        </div>

        <button
          className="mobile-modules btn btn-secondary"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
        >
          {menuOpen ? 'Cerrar menú' : 'Menú de módulos'}
        </button>

        <div className="nav-section-label">Menú de trabajo</div>

        {(access.admin || access.manageEmpadronadores) && (
          <button
            className={`nav-btn ${activeTab === 'admin' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('admin');
              setMenuOpen(false);
            }}
            style={{ justifyContent: 'space-between' }}
          >
            <span>
              {access.superAdmin
                ? 'Gobernanza y Administración'
                : access.orgAdmin
                ? 'Mi Organización'
                : 'Empadronadores'}
            </span>
            {access.superAdmin && pendingOrgsCount > 0 && (
              <span className="badge badge-rojo mono" title="Solicitudes de organizaciones pendientes">
                {formatInteger(pendingOrgsCount)}
              </span>
            )}
          </button>
        )}

        <button
          className={`nav-btn ${maestros && activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('dashboard');
            setMenuOpen(false);
          }}
        >
          <LayoutDashboard size={18} />
          <span>Resumen general</span>
        </button>

        {(access.logistics || access.distribute) && (
          <button
            className={`nav-btn ${maestros && activeTab === 'logistica' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('logistica');
              setMenuOpen(false);
            }}
          >
            <Truck size={18} />
            <span>{access.distribute && !access.logistics ? 'Recibir envíos' : 'Donaciones y envíos'}</span>
          </button>
        )}

        {(access.register || access.distribute || access.merge) && (
          <button
            className={`nav-btn ${maestros && activeTab === 'atencion' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('atencion');
              setMenuOpen(false);
            }}
          >
            <HeartHandshake size={18} />
            <span>Atención a familias</span>
          </button>
        )}

        {access.audit && (
          <button
            className={`nav-btn ${maestros && activeTab === 'auditoria' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('auditoria');
              setMenuOpen(false);
            }}
          >
            <ShieldCheck size={18} />
            <span>Historial y auditoría</span>
          </button>
        )}

        <div className="sidebar-footer">
          <div className="user-pill">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge badge-info mono">{roleLabels[user.rol] || user.rol}</span>
              <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                ID #{user.id_usuario}
              </span>
            </div>
            <div className="user-name" style={{ marginTop: '0.4rem' }}>
              {user.nombre_completo}
            </div>
            <div className="user-org">{user.nombre_organizacion}</div>
            {user.asignaciones?.slice(0, 3).map((a, index) => (
              <div className="user-org" key={index}>
                {a.nombre_acopio || a.nombre_albergue}
              </div>
            ))}
          </div>

          <button className="btn btn-secondary" style={{ width: '100%' }} onClick={handleLogout}>
            <LogOut size={15} /> Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div>
            <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>
              {activeTab === 'admin' &&
                (access.superAdmin
                  ? 'Gobernanza y Administración General'
                  : access.orgAdmin
                  ? `Administración · ${user.nombre_organizacion}`
                  : `Empadronadores · ${user.nombre_organizacion}`)}
              {maestros && activeTab === 'dashboard' && 'Resumen de la ayuda humanitaria'}
              {maestros && (access.logistics || access.distribute) && activeTab === 'logistica' && 'Donaciones y distribución'}
              {maestros && (access.register || access.distribute || access.merge) && activeTab === 'atencion' && 'Atención y registro de familias'}
              {maestros && access.audit && activeTab === 'auditoria' && 'Historial de operaciones'}
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
              {user.nombre_organizacion}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Tooltip text="Estado de conexión en tiempo real con Oracle AI Database 26ai" position="left">
              <span className="badge badge-verde mono">
                <Database size={13} />
                {dbHealth ? 'Servicio conectado' : 'Comprobando conexión…'}
              </span>
            </Tooltip>
          </div>
        </header>

        <main className="content-container">
          {!access.admin && !user.asignaciones?.length && (
            <p role="status" className="alert-banner">
              Todavía no tienes {user.rol === 'GESTOR_ACOPIO' ? 'un centro de acopio' : 'un albergue'} asignado.
              Pídele al administrador de tu organización que te asigne uno en Administración → Asignar personal.
              Mientras tanto solo puedes ver el resumen general.
            </p>
          )}
          {(access.admin || access.manageEmpadronadores) && activeTab === 'admin' && (
            <AdminView
              user={user}
              onRefresh={cargarMaestrosYHealth}
              onPendingChange={setPendingOrgsCount}
            />
          )}
          {loadError && (
            <div role="alert" className="alert-banner alert-error">
              <span>{loadError}</span>
              <button className="btn btn-secondary" onClick={cargarMaestrosYHealth}>
                Reintentar
              </button>
            </div>
          )}
          {!maestros && !loadError && activeTab !== 'admin' && <AppWorkspaceSkeleton />}
          {maestros && activeTab === 'dashboard' &&
            (user.rol === 'GESTOR_ACOPIO' ? (
              <DepotDashboard catalog={scopedMaestros} />
            ) : (
              <DashboardCoen maestros={scopedMaestros} user={user} />
            ))}
          {maestros && (access.logistics || access.distribute) && activeTab === 'logistica' && (
            <LogisticaMacroView
              maestros={scopedMaestros}
              user={user}
              onGlobalRefresh={cargarMaestrosYHealth}
            />
          )}
          {maestros && (access.register || access.distribute || access.merge) && activeTab === 'atencion' && (
            <AtencionHumanitariaView
              maestros={scopedMaestros}
              user={user}
              onGlobalRefresh={cargarMaestrosYHealth}
            />
          )}
          {maestros && access.audit && activeTab === 'auditoria' && <AuditoriaForenseView />}
        </main>
      </div>
    </div>
  );
}
