import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Home,
  RefreshCw,
  UserCheck,
  UserPlus,
  Warehouse,
  XCircle
} from 'lucide-react';
import CatalogSelect from './CatalogSelect';
import ConfirmationModal from './ConfirmationModal';
import LocationPicker from './LocationPicker';
import ModuleTabs from './ModuleTabs';
import UbigeoCascade from './UbigeoCascade';
import { FormSkeleton, TableSkeleton } from './Skeleton';
import { InfoTip } from './Tooltip';
import { api } from '../services/api';
import { permissions, roleLabels } from '../services/permissions';
import { formatInteger, formatNumber } from '../utils/format';

const forms = {
  organizaciones: {
    title: 'Crear organización',
    subtitle: 'Registra instituciones públicas, ONG, municipalidades o entidades aliadas.',
    cta: 'Crear organización',
    sections: [
      {
        title: 'Identificación institucional',
        fields: [
          { name: 'ruc', label: 'RUC', placeholder: 'Ej. 20131370645', tip: 'Registro Único de Contribuyentes de 11 dígitos.' },
          {
            name: 'tipo',
            label: 'Tipo de organización',
            type: ['ESTADO_CENTRAL', 'MUNICIPALIDAD', 'ONG', 'EMPRESA_PRIVADA', 'COMUNIDAD', 'IGLESIA', 'DEFENSA_CIVIL'],
            placeholder: 'Selecciona un tipo'
          },
          { name: 'nombre', label: 'Nombre de la organización', placeholder: 'Ej. Cruz Roja Peruana - Filial Lima', wide: true }
        ]
      },
      {
        title: 'Datos de contacto (opcional)',
        fields: [
          { name: 'telefono', label: 'Teléfono', type: 'optional', placeholder: 'Ej. (01) 265-8783 o 987 654 321' },
          { name: 'email', label: 'Correo electrónico', type: 'optional', placeholder: 'Ej. coordinacion@organizacion.pe' }
        ]
      }
    ]
  },
  usuarios: {
    title: 'Crear usuario',
    subtitle: 'Crea cuentas operativas vinculadas a la organización correspondiente.',
    cta: 'Crear usuario',
    sections: [
      {
        title: 'Organización y perfil',
        fields: [
          {
            name: 'id_organizacion',
            label: 'Organización',
            type: 'organizaciones',
            wide: true,
            superAdminOnly: true,
            placeholder: 'Buscar o seleccionar organización…'
          },
          {
            name: 'rol',
            label: 'Rol operativo',
            type: 'roles_disponibles',
            placeholder: 'Selecciona un rol',
            tip: 'Define los módulos y acciones que podrá ejecutar esta cuenta.'
          }
        ]
      },
      {
        title: 'Datos personales y acceso',
        fields: [
          { name: 'tipo_documento', label: 'Tipo de documento', type: ['DNI', 'CE', 'PASAPORTE'], placeholder: 'Selecciona documento' },
          { name: 'num_documento', label: 'Número de documento', placeholder: 'Ej. 74281930' },
          { name: 'nombres', label: 'Nombres', placeholder: 'Ej. María Elena' },
          { name: 'apellidos', label: 'Apellidos', placeholder: 'Ej. Quispe Mamani' },
          { name: 'email', label: 'Correo institucional', type: 'email', wide: true, placeholder: 'Ej. mquispe@ayni.pe' }
        ]
      }
    ]
  },
  emergencias: {
    title: 'Registrar emergencia',
    subtitle: 'Declara un nuevo evento de emergencia con ubicación geográfica.',
    cta: 'Registrar emergencia',
    map: true,
    geography: true,
    sections: [
      {
        title: 'Datos del evento',
        fields: [
          { name: 'nombre', label: 'Nombre del evento', wide: true, placeholder: 'Ej. Huayco en quebrada San Antonio - Chosica' },
          { name: 'tipo_fenomeno', label: 'Fenómeno', type: ['SISMO', 'HUAYCO', 'INUNDACION', 'DESLIZAMIENTO', 'HELADA_FRIAJE', 'INCENDIO', 'TSUNAMI', 'OTRO'], placeholder: 'Selecciona fenómeno' },
          { name: 'nivel_afectacion', label: 'Nivel de afectación', type: ['LEVE', 'MODERADO', 'SEVERO', 'CRITICO', 'MEGA_DESASTRE'], placeholder: 'Selecciona nivel', tip: 'Grado de impacto reportado por Defensa Civil o COEN.' },
          { name: 'fecha_inicio', label: 'Fecha de inicio', type: 'date' },
          { name: 'codigo_sinpad', label: 'Código INDECI (opcional)', type: 'optional', placeholder: 'Ej. SINPAD-2026-0142', tip: 'Código oficial del registro SINPAD / INDECI si ya fue asignado.' }
        ]
      }
    ]
  },
  albergues: {
    title: 'Abrir albergue',
    subtitle: 'Habilita un albergue temporal asociado a una emergencia.',
    cta: 'Abrir albergue',
    map: true,
    geography: true,
    sections: [
      {
        title: 'Vinculación e identificación',
        fields: [
          { name: 'id_emergencia', label: 'Emergencia asociada', type: 'emergencias', wide: true, placeholder: 'Buscar o seleccionar emergencia…' },
          { name: 'id_organizacion', label: 'Organización administradora', type: 'organizaciones', wide: true, superAdminOnly: true, placeholder: 'Buscar o seleccionar organización…' },
          { name: 'nombre', label: 'Nombre del albergue', wide: true, placeholder: 'Ej. Albergue Temporal Estadio Municipal' },
          { name: 'direccion', label: 'Dirección exacta', wide: true, placeholder: 'Ej. Av. Lima Sur 450, Lurigancho-Chosica' }
        ]
      },
      {
        title: 'Capacidad física y servicios',
        fields: [
          { name: 'capacidad_maxima', label: 'Aforo de personas', type: 'number', placeholder: 'Ej. 250', tip: 'Número máximo de personas que puede alojar el albergue.' },
          { name: 'capacidad_almacen_m3', label: 'Almacén (m³)', type: 'number', placeholder: 'Ej. 45.5', tip: 'Volumen disponible en metros cúbicos para víveres e insumos.' },
          { name: 'capacidad_almacen_kg', label: 'Almacén (kg)', type: 'number', placeholder: 'Ej. 5000', tip: 'Peso máximo soportado en kilogramos.' },
          { name: 'tiene_olla_comun', label: 'Cuenta con olla común', type: 'checkbox' }
        ]
      }
    ]
  },
  acopios: {
    title: 'Abrir centro de acopio',
    subtitle: 'Registra un almacén o hub logístico para recibir y despachar donaciones.',
    cta: 'Abrir centro de acopio',
    map: true,
    geography: true,
    sections: [
      {
        title: 'Datos del centro logístico',
        fields: [
          { name: 'id_organizacion', label: 'Organización administradora', type: 'organizaciones', wide: true, superAdminOnly: true, placeholder: 'Buscar o seleccionar organización…' },
          { name: 'nombre', label: 'Nombre del centro de acopio', wide: true, placeholder: 'Ej. Hub Logístico Central - Lima Este' },
          { name: 'direccion', label: 'Dirección exacta', wide: true, placeholder: 'Ej. Carretera Central Km 14.5, Ate' },
          { name: 'tipo_punto', label: 'Tipo de centro', type: ['CENTRAL', 'LOCAL'], placeholder: 'Selecciona tipo' },
          { name: 'capacidad_m3', label: 'Capacidad (m³)', type: 'number', placeholder: 'Ej. 180.0' },
          { name: 'capacidad_max_kg', label: 'Capacidad (kg)', type: 'number', placeholder: 'Ej. 25000' }
        ]
      }
    ]
  }
};

const identifiers = { organizaciones: 'id_organizacion', emergencias: 'id_emergencia' };

function buildConfirmationPayload(entity, submitted, response, data, currentUser) {
  const orgName =
    data.organizaciones?.find((o) => String(o.id_organizacion) === String(submitted.id_organizacion))?.nombre ||
    currentUser?.nombre_organizacion ||
    '';
  const emergName =
    data.emergencias?.find((e) => String(e.id_emergencia) === String(submitted.id_emergencia))?.nombre || '';

  if (entity === 'emergencias') {
    return {
      title: 'Emergencia registrada',
      detail: submitted.nombre,
      message: response.message || 'El evento quedó registrado en el sistema.',
      hideClose: true,
      autoClose: true,
      duration: 3500,
      details: [
        { label: 'ID registro', value: response.id ? `#${formatInteger(response.id)}` : '', mono: true },
        { label: 'Fenómeno', value: submitted.tipo_fenomeno?.replaceAll('_', ' ') },
        { label: 'Nivel de afectación', value: submitted.nivel_afectacion?.replaceAll('_', ' ') },
        { label: 'Fecha de inicio', value: submitted.fecha_inicio, mono: true },
        { label: 'Código INDECI', value: submitted.codigo_sinpad || 'Sin código asignado', mono: Boolean(submitted.codigo_sinpad) }
      ]
    };
  }

  if (entity === 'organizaciones') {
    return {
      title: 'Organización creada',
      detail: submitted.nombre,
      message: response.message || 'La entidad quedó lista para asociar usuarios y sedes.',
      autoClose: false,
      entity: 'organizaciones',
      created: { ...submitted, id: response.id, entity },
      details: [
        { label: 'RUC', value: submitted.ruc, mono: true },
        { label: 'Tipo', value: submitted.tipo?.replaceAll('_', ' ') },
        { label: 'Teléfono', value: submitted.telefono || 'No registrado' }
      ]
    };
  }

  if (entity === 'usuarios') {
    return {
      title: 'Usuario operativo creado',
      detail: `${submitted.nombres} ${submitted.apellidos}`,
      message: response.message || 'El operador ya puede iniciar sesión con su clave inicial.',
      autoClose: false,
      entity: 'usuarios',
      created: { ...submitted, id: response.id, entity, auto_asignado: Boolean(response.auto_asignado) },
      details: [
        { label: 'Organización', value: orgName },
        { label: 'Documento', value: `${submitted.tipo_documento} ${submitted.num_documento}`, mono: true },
        { label: 'Rol', value: roleLabels[submitted.rol] || submitted.rol },
        { label: 'Contraseña inicial', value: `Ayni${submitted.num_documento}`, mono: true }
      ]
    };
  }

  if (entity === 'albergues') {
    return {
      title: 'Albergue habilitado',
      detail: submitted.nombre,
      message: response.message || 'El albergue ya se encuentra operativo en el mapa.',
      autoClose: true,
      duration: 4200,
      details: [
        { label: 'Emergencia', value: emergName },
        { label: 'Organización', value: orgName },
        { label: 'Aforo máximo', value: `${formatInteger(submitted.capacidad_maxima)} personas` },
        {
          label: 'Almacén',
          value: `${formatNumber(submitted.capacidad_almacen_kg)} kg · ${formatNumber(submitted.capacidad_almacen_m3)} m³`
        },
        { label: 'Olla común', value: submitted.tiene_olla_comun ? 'Sí habilitada' : 'No' }
      ]
    };
  }

  return {
    title: 'Centro de acopio habilitado',
    detail: submitted.nombre,
    message: response.message || 'El centro logístico quedó listo para recibir donaciones.',
    autoClose: true,
    duration: 4200,
    details: [
      { label: 'Organización', value: orgName },
      { label: 'Tipo de centro', value: submitted.tipo_punto?.replaceAll('_', ' ') },
      {
        label: 'Capacidad',
        value: `${formatNumber(submitted.capacidad_max_kg)} kg · ${formatNumber(submitted.capacidad_m3)} m³`
      }
    ]
  };
}

// =============================================================================
// BANDEJA DE SOLICITUDES PENDIENTES (EXCLUSIVO SUPER_ADMIN)
// =============================================================================
function PendingRequestsTab({ requests, loading, onReload, onApprove, onReject, busyId }) {
  return (
    <section className="card panel-card">
      <div className="card-header">
        <div>
          <div className="card-title">
            <Bell size={18} color="var(--accent)" />
            Solicitudes de organizaciones pendientes
          </div>
          <div className="card-subtitle">
            Revisa y aprueba el acceso de nuevas ONG, municipalidades o juntas vecinales a la red humanitaria.
          </div>
        </div>
        <button type="button" className="btn btn-secondary" onClick={onReload} disabled={loading}>
          <RefreshCw size={15} /> Actualizar
        </button>
      </div>

      {loading && !requests.length ? (
        <TableSkeleton rows={5} cols={6} />
      ) : !requests.length ? (
        <div className="inline-note" style={{ textAlign: 'center', padding: '1.5rem' }}>
          No hay solicitudes pendientes de revisión en este momento.
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Organización</th>
                <th>RUC / Identificador</th>
                <th>Tipo</th>
                <th>Primer Administrador</th>
                <th>Fecha solicitud</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((req) => (
                <tr key={req.id_organizacion}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{req.nombre_organizacion}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                      {[req.telefono_organizacion, req.email_organizacion].filter(Boolean).join(' · ') || 'Sin contacto adicional'}
                    </div>
                  </td>
                  <td>
                    <div className="mono" style={{ fontWeight: 700 }}>{req.ruc}</div>
                    {req.es_sin_ruc && (
                      <span className="badge badge-naranja" style={{ marginTop: '0.25rem' }}>
                        Sin RUC — Validación manual
                      </span>
                    )}
                  </td>
                  <td>
                    <span className="badge badge-info">
                      {String(req.tipo_organizacion || '').replaceAll('_', ' ')}
                    </span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>
                      {req.nombres} {req.apellidos}
                    </div>
                    <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                      {req.tipo_documento}: {req.num_documento} · {req.email_admin}
                    </div>
                  </td>
                  <td className="mono" style={{ fontSize: '0.78rem' }}>
                    {req.fecha_registro ? new Date(req.fecha_registro).toLocaleString('es-PE') : '—'}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-success"
                        style={{ minHeight: 34, padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                        disabled={busyId === req.id_organizacion}
                        onClick={() => onApprove(req)}
                      >
                        <CheckCircle2 size={15} /> Aprobar
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        style={{ minHeight: 34, padding: '0.35rem 0.75rem', fontSize: '0.8rem' }}
                        disabled={busyId === req.id_organizacion}
                        onClick={() => onReject(req)}
                      >
                        <XCircle size={15} /> Rechazar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function EntityTabForm({
  entity,
  data,
  currentUser,
  isSuperAdmin,
  isShelterChief,
  refresh,
  prefill,
  onClearPrefill,
  onConfirmed
}) {
  const config = forms[entity];
  const singleRole = entity === 'usuarios' && data?.roles?.length === 1 ? data.roles[0] : '';
  const initialValues = () => ({
    ...(singleRole ? { rol: singleRole } : {}),
    ...(prefill || {})
  });
  const [values, setValues] = useState(initialValues);
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [mapFocus, setMapFocus] = useState(null);

  useEffect(() => {
    setValues(initialValues());
    setFeedback(null);
    setMapFocus(null);
  }, [entity, prefill, singleRole]);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setFeedback(null);
    const submitted = { ...values, ...(singleRole ? { rol: singleRole } : {}) };
    try {
      const response = await api.post('/admin/' + entity, submitted);
      setValues(singleRole ? { rol: singleRole } : {});
      onClearPrefill?.();
      setResetKey((k) => k + 1);
      await refresh();
      onConfirmed?.(buildConfirmationPayload(entity, submitted, response, data, currentUser));
    } catch (error) {
      setFeedback({ type: 'error', title: error.title || 'Error al guardar', message: error.message });
    } finally {
      setBusy(false);
    }
  }

  const hasAddressField = config.sections.some((sec) =>
    sec.fields.some((f) => f.name === 'direccion')
  );

  const renderField = (field) => {
    const { name, label, type = 'text', wide = false, placeholder = '', tip, superAdminOnly = false } = field;
    if (superAdminOnly && !isSuperAdmin) return null;

    const options =
      type === 'roles_disponibles'
        ? (data.roles || Object.keys(roleLabels)).map((v) => ({ value: v, label: roleLabels[v] || v }))
        : Array.isArray(type)
        ? type.map((v) => ({ value: v, label: roleLabels[v] || v.replaceAll('_', ' ') }))
        : data[type]?.map((v) => ({ value: v[identifiers[type]], label: v.nombre }));

    const isCheckbox = type === 'checkbox';
    const labelClass = [wide ? 'form-field-wide' : '', isCheckbox ? 'form-checkbox-field' : '']
      .filter(Boolean)
      .join(' ');

    if (options && !Array.isArray(type) && type !== 'roles_disponibles') {
      return (
        <div key={name} className={['form-group', wide ? 'form-field-wide' : ''].filter(Boolean).join(' ')}>
          <span className="field-label-row">
            <span>{label}</span>
            {tip && <InfoTip text={tip} />}
          </span>
          <CatalogSelect
            label={label}
            name={name}
            placeholder={placeholder || `Buscar o seleccionar ${label.toLowerCase()}…`}
            required
            value={values[name] ?? ''}
            onChange={(e) => setValues({ ...values, [name]: e.target.value })}
          >
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </CatalogSelect>
        </div>
      );
    }

    return (
      <label key={name} className={labelClass || undefined}>
        {!isCheckbox && (
          <span className="field-label-row">
            <span>{label}</span>
            {tip && <InfoTip text={tip} />}
          </span>
        )}
        {options ? (
          <select
            name={name}
            required
            value={values[name] ?? ''}
            onChange={(e) => setValues({ ...values, [name]: e.target.value })}
          >
            <option value="">{placeholder || 'Selecciona una opción'}</option>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        ) : isCheckbox ? (
          <>
            <input
              type="checkbox"
              checked={!!values[name]}
              onChange={(e) => setValues({ ...values, [name]: e.target.checked })}
            />
            <span>{label}</span>
          </>
        ) : (
          <input
            name={name}
            required={type !== 'optional'}
            type={type === 'optional' ? 'text' : type}
            placeholder={placeholder}
            min={name === 'capacidad_maxima' ? 1 : type === 'number' ? 0.01 : undefined}
            step={name === 'capacidad_maxima' ? '1' : 'any'}
            value={values[name] ?? ''}
            onChange={(e) => setValues({ ...values, [name]: e.target.value })}
          />
        )}
      </label>
    );
  };

  const currentOrgName =
    currentUser?.nombre_organizacion ||
    data?.mi_organizacion?.nombre ||
    data?.organizaciones?.[0]?.nombre ||
    '';

  const renderSections = () => (
    <>
      {!isSuperAdmin && ['usuarios', 'albergues', 'acopios'].includes(entity) && (
        <div className="inline-note" style={{ marginBottom: '0.85rem' }}>
          Organización asignada automáticamente: <strong>{currentOrgName || 'Tu organización'}</strong>
          {isShelterChief && entity === 'usuarios' && (
            <> · El nuevo empadronador quedará asignado automáticamente a tu albergue.</>
          )}
        </div>
      )}
      {config.sections.map((section, idx) => (
        <div className="form-section" key={section.title}>
          <div className="form-section-title">
            <span className="form-step-badge">{idx + 1}</span>
            <span>{section.title}</span>
          </div>
          <div className="form-grid" style={{ marginBottom: 0 }}>
            {section.fields.map(renderField)}
          </div>
        </div>
      ))}
      {config.geography && (
        <UbigeoCascade
          departamentosSeed={data.departamentos}
          stepNumber={config.sections.length + 1}
          value={values.id_distrito || ''}
          onChange={(id_distrito) => setValues((v) => ({ ...v, id_distrito }))}
          onLocationChange={(loc) => setMapFocus(loc)}
        />
      )}
    </>
  );

  return (
    <section className="card admin-form-card">
      <div className="card-header">
        <div>
          <div className="card-title">{config.title}</div>
          <div className="card-subtitle">{config.subtitle}</div>
        </div>
      </div>

      <div className="admin-form-body">
        {feedback && (
          <div role="alert" className="alert-banner alert-error">
            <div>
              <strong>{feedback.title}</strong>
              <p>{feedback.message}</p>
            </div>
            <button type="button" className="btn btn-secondary" onClick={() => setFeedback(null)}>
              Cerrar
            </button>
          </div>
        )}

        <form key={resetKey} onSubmit={save}>
          {config.map ? (
            <div className="admin-split-form">
              <div>{renderSections()}</div>
              <div>
                <LocationPicker
                  addressField={hasAddressField}
                  focusLocation={mapFocus}
                  value={values}
                  onChange={(coords) => setValues((v) => ({ ...v, ...coords }))}
                />
              </div>
            </div>
          ) : (
            <>
              {renderSections()}
              {entity === 'usuarios' && (
                <p className="inline-note">
                  La contraseña inicial será <strong>Ayni</strong> seguida del número de documento. El usuario deberá cambiarla al ingresar por primera vez.
                </p>
              )}
            </>
          )}

          <div className="form-footer-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => {
                setValues({});
                setFeedback(null);
                setResetKey((k) => k + 1);
              }}
            >
              Limpiar formulario
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Check size={17} />
              {busy ? 'Guardando…' : config.cta}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}

function AssignmentTabForm({ data, initialUser = null, onClearInitialUser, onConfirmed }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [user, setUser] = useState(initialUser);
  const [form, setForm] = useState({
    tipo: initialUser?.rol === 'GESTOR_ACOPIO' ? 'acopio' : 'albergue',
    sede: '',
    fecha_desde: '',
    fecha_hasta: ''
  });
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialUser) {
      setUser(initialUser);
      setForm({
        tipo: initialUser.rol === 'GESTOR_ACOPIO' ? 'acopio' : 'albergue',
        sede: '',
        fecha_desde: '',
        fecha_hasta: ''
      });
      setFeedback(null);
    }
  }, [initialUser]);

  useEffect(() => {
    let active = true;
    if (q.trim().length < 3) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      api
        .get('/usuarios/buscar-operativos?q=' + encodeURIComponent(q))
        .then((res) => {
          if (active) setResults(res.usuarios);
        })
        .catch((error) => {
          if (active) setFeedback({ type: 'error', title: 'No se pudo buscar', message: error.message });
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [q]);

  async function save(event) {
    event.preventDefault();
    if (!user) {
      setFeedback({
        type: 'error',
        title: 'Selecciona un operador',
        message: 'Busca y selecciona una persona antes de guardar la asignación.'
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const result = await api.post('/admin/asignaciones', {
        id_usuario: user.id_usuario,
        ['id_' + form.tipo]: form.sede,
        fecha_desde: new Date(form.fecha_desde).toISOString(),
        fecha_hasta: form.fecha_hasta ? new Date(form.fecha_hasta).toISOString() : null
      });
      const sedeList = data[form.tipo === 'albergue' ? 'albergues' : 'acopios'] || [];
      const sedeName =
        sedeList.find((s) => String(s['id_' + form.tipo]) === String(form.sede))?.nombre || '';

      onConfirmed?.({
        title: 'Personal asignado',
        detail: `${user.nombres} ${user.apellidos}`,
        message: result.message || 'El operador ya cuenta con turno vigente en la sede.',
        autoClose: true,
        duration: 4000,
        details: [
          { label: 'Tipo de sede', value: form.tipo === 'albergue' ? 'Albergue' : 'Centro de acopio' },
          { label: 'Sede asignada', value: sedeName },
          { label: 'Inicio de turno', value: form.fecha_desde.replace('T', ' '), mono: true },
          { label: 'Fin de turno', value: form.fecha_hasta ? form.fecha_hasta.replace('T', ' ') : 'Sin fecha límite', mono: Boolean(form.fecha_hasta) }
        ]
      });

      setUser(null);
      setQ('');
      setResults([]);
      setForm({ tipo: 'albergue', sede: '', fecha_desde: '', fecha_hasta: '' });
      onClearInitialUser?.();
    } catch (error) {
      setFeedback({ type: 'error', title: error.title || 'Error al asignar', message: error.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card admin-form-card">
      <div className="card-header">
        <div>
          <div className="card-title">Asignar personal operativo</div>
          <div className="card-subtitle">Vincula operadores a un albergue o centro de acopio de tu organización.</div>
        </div>
      </div>

      <div className="admin-form-body">
        {feedback && (
          <div role="alert" className="alert-banner alert-error">
            <div>
              <strong>{feedback.title}</strong>
              <p>{feedback.message}</p>
            </div>
            <button type="button" className="btn btn-secondary" onClick={() => setFeedback(null)}>
              Cerrar
            </button>
          </div>
        )}

        <form onSubmit={save}>
          <div className="admin-split-form">
            <div className="form-section" style={{ marginBottom: 0 }}>
              <div className="form-section-title">
                <span className="form-step-badge">1</span>
                <span>Seleccionar operador</span>
              </div>

              <label>
                <span className="field-label-row">
                  <span>Buscar por documento o nombre</span>
                  <InfoTip text="Escribe al menos 3 caracteres del DNI, nombres o apellidos del operador." />
                </span>
                <input
                  value={q}
                  placeholder="Ej. 74281930 o María Quispe…"
                  onChange={(e) => {
                    setQ(e.target.value);
                    setUser(null);
                    setResults([]);
                    onClearInitialUser?.();
                  }}
                />
              </label>

              {user && (
                <div className="inline-note" style={{ marginTop: '0.85rem', marginBottom: 0 }}>
                  Operador seleccionado: <strong>{user.nombres} {user.apellidos}</strong>
                  {user.rol ? ` · ${roleLabels[user.rol] || user.rol}` : ''}
                </div>
              )}

              <div className="operator-results" style={{ marginTop: '0.75rem', maxHeight: 240 }}>
                {results.slice(0, 5).map((result) => (
                  <button
                    type="button"
                    className="operator-option"
                    key={result.id_usuario}
                    aria-pressed={user?.id_usuario === result.id_usuario}
                    onClick={() => {
                      setUser(result);
                      setForm({
                        ...form,
                        tipo: result.rol === 'GESTOR_ACOPIO' ? 'acopio' : 'albergue',
                        sede: ''
                      });
                    }}
                  >
                    <strong>
                      {result.nombres} {result.apellidos}
                    </strong>
                    <span>
                      {result.num_documento} · {roleLabels[result.rol]}
                    </span>
                    <small>{result.organizacion}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="form-section" style={{ marginBottom: 0 }}>
              <div className="form-section-title">
                <span className="form-step-badge">2</span>
                <span>Sede y horario del turno</span>
              </div>

              <div className="form-grid" style={{ marginBottom: 0 }}>
                <label>
                  <span className="field-label-row">Tipo de sede</span>
                  <select
                    value={form.tipo}
                    onChange={(e) => setForm({ ...form, tipo: e.target.value, sede: '' })}
                    disabled
                  >
                    <option value="albergue">Albergue</option>
                    <option value="acopio">Centro de acopio</option>
                  </select>
                </label>

                <div className="form-group form-field-wide">
                  <span className="field-label-row">Sede operativa</span>
                  <CatalogSelect
                    label="Sede"
                    placeholder="Buscar o seleccionar sede…"
                    required
                    value={form.sede || ''}
                    onChange={(e) => setForm({ ...form, sede: e.target.value })}
                  >
                    <option value="">Selecciona</option>
                    {data[form.tipo === 'albergue' ? 'albergues' : 'acopios'].map((s) => (
                      <option key={s['id_' + form.tipo]} value={s['id_' + form.tipo]}>
                        {s.nombre}
                      </option>
                    ))}
                  </CatalogSelect>
                </div>

                <label>
                  <span className="field-label-row">Inicio de turno</span>
                  <input
                    required
                    type="datetime-local"
                    value={form.fecha_desde}
                    onChange={(e) => setForm({ ...form, fecha_desde: e.target.value })}
                  />
                </label>

                <label>
                  <span className="field-label-row">Fin de turno (opcional)</span>
                  <input
                    type="datetime-local"
                    value={form.fecha_hasta}
                    min={form.fecha_desde}
                    onChange={(e) => setForm({ ...form, fecha_hasta: e.target.value })}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="form-footer-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <UserCheck size={17} />
              {busy ? 'Guardando…' : 'Guardar asignación'}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}

export default function AdminView({ user, onRefresh, onPendingChange }) {
  const resolvedUser =
    user ||
    (() => {
      try {
        const saved = localStorage.getItem('ayni_user');
        return saved ? JSON.parse(saved) : null;
      } catch (_) {
        return null;
      }
    })();
  const access = permissions(resolvedUser);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState(() => (access.superAdmin ? 'solicitudes' : 'usuarios'));
  const [userPrefill, setUserPrefill] = useState(null);
  const [assignUser, setAssignUser] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);

  const [pending, setPending] = useState([]);
  const [loadingPending, setLoadingPending] = useState(false);
  const [busyReqId, setBusyReqId] = useState(null);

  const isSuperAdmin = data?.es_super_admin ?? access.superAdmin;
  const isShelterChief = Boolean(data?.es_jefe_albergue) || resolvedUser?.rol === 'JEFE_ALBERGUE';

  async function loadPending(forceSuper = isSuperAdmin) {
    if (!forceSuper) return;
    setLoadingPending(true);
    try {
      const res = await api.get('/admin/solicitudes-pendientes');
      setPending(res.data || []);
      onPendingChange?.(res.total || 0);
    } catch (_) {
    } finally {
      setLoadingPending(false);
    }
  }

  async function load() {
    try {
      const res = await api.get('/admin/catalogos');
      setData(res);
      setError('');
      if (res.es_super_admin) {
        loadPending(true);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (error) return <p role="alert" className="alert-banner alert-error">{error}</p>;
  if (!data) return <FormSkeleton fields={6} />;

  const refresh = async () => {
    await load();
    await loadPending();
    await onRefresh();
  };

  async function handleApprove(reqItem) {
    setBusyReqId(reqItem.id_organizacion);
    try {
      const res = await api.post(`/admin/solicitudes/${reqItem.id_organizacion}/aprobar`, {});
      await refresh();
      setConfirmModal({
        title: 'Organización aprobada',
        detail: reqItem.nombre_organizacion,
        message: res.message,
        autoClose: true,
        duration: 4200,
        details: [
          { label: 'RUC / Código', value: reqItem.ruc, mono: true },
          { label: 'Administrador activado', value: `${reqItem.nombres} ${reqItem.apellidos}` },
          { label: 'Correo de acceso', value: reqItem.email_admin, mono: true }
        ]
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyReqId(null);
    }
  }

  async function handleReject(reqItem) {
    setBusyReqId(reqItem.id_organizacion);
    try {
      const res = await api.post(`/admin/solicitudes/${reqItem.id_organizacion}/rechazar`, {});
      await refresh();
      setConfirmModal({
        title: 'Solicitud rechazada',
        detail: reqItem.nombre_organizacion,
        message: res.message,
        autoClose: true,
        duration: 3800,
        details: [
          { label: 'RUC / Código', value: reqItem.ruc, mono: true },
          { label: 'Estado', value: 'RECHAZADA' }
        ]
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyReqId(null);
    }
  }

  // Super admin: organizaciones (con solicitudes), emergencias y usuarios.
  // Admin de organización: su personal (crear y asignar sede) y sus sedes (albergues y acopios).
  // Jefe de albergue: crear y asignar empadronadores para su albergue.
  const tabs = isSuperAdmin
    ? [
        {
          id: 'solicitudes',
          sections: ['solicitudes', 'organizaciones'],
          label: 'Organizaciones',
          icon: Building2,
          badge: pending.length ? formatInteger(pending.length) : undefined,
          badgeTone: pending.length ? 'danger' : ''
        },
        { id: 'emergencias', label: 'Emergencias', icon: AlertTriangle },
        { id: 'usuarios', label: 'Usuarios', icon: UserPlus }
      ]
    : isShelterChief
    ? [{ id: 'usuarios', sections: ['usuarios', 'asignaciones'], label: 'Empadronadores', icon: UserCheck }]
    : [
        { id: 'usuarios', sections: ['usuarios', 'asignaciones'], label: 'Personal', icon: UserCheck },
        { id: 'albergues', sections: ['albergues', 'acopios'], label: 'Sedes', icon: Home }
      ];

  const renderModalActions = () => {
    if (!confirmModal?.created) return null;
    const c = confirmModal.created;
    if (c.entity === 'organizaciones') {
      return (
        <>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setUserPrefill({ id_organizacion: String(c.id) });
              setTab('usuarios');
              setConfirmModal(null);
            }}
          >
            Crear usuario en esta organización
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirmModal(null)}>
            Finalizar
          </button>
        </>
      );
    }
    if (c.entity === 'usuarios') {
      return (
        <>
          {!isSuperAdmin && !c.auto_asignado && !['SUPER_ADMIN', 'ADMIN_ORG'].includes(c.rol) && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setAssignUser({ ...c, id_usuario: c.id });
                setTab('asignaciones');
                setConfirmModal(null);
              }}
            >
              Asignar sede ahora
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              if (c.id_organizacion) setUserPrefill({ id_organizacion: String(c.id_organizacion) });
              setConfirmModal(null);
            }}
          >
            Crear otro usuario
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setConfirmModal(null)}>
            Finalizar
          </button>
        </>
      );
    }
    return null;
  };

  return (
    <>
      <ModuleTabs tabs={tabs} activeTab={tab} onChange={setTab}>
        {(current) => {
          if (current === 'solicitudes' && isSuperAdmin) {
            return (
              <PendingRequestsTab
                requests={pending}
                loading={loadingPending}
                onReload={() => loadPending(true)}
                onApprove={handleApprove}
                onReject={handleReject}
                busyId={busyReqId}
              />
            );
          }
          if (current === 'asignaciones') {
            return (
              <AssignmentTabForm
                data={data}
                initialUser={assignUser}
                onClearInitialUser={() => setAssignUser(null)}
                onConfirmed={(info) => setConfirmModal(info)}
              />
            );
          }
          return (
            <EntityTabForm
              key={current}
              entity={current}
              data={data}
              currentUser={resolvedUser}
              isSuperAdmin={isSuperAdmin}
              isShelterChief={isShelterChief}
              refresh={refresh}
              prefill={current === 'usuarios' ? userPrefill : null}
              onClearPrefill={() => setUserPrefill(null)}
              onConfirmed={(info) => setConfirmModal(info)}
            />
          );
        }}
      </ModuleTabs>

      <ConfirmationModal
        open={Boolean(confirmModal)}
        title={confirmModal?.title}
        detail={confirmModal?.detail}
        message={confirmModal?.message}
        details={confirmModal?.details}
        duration={confirmModal?.duration ?? 3800}
        autoClose={confirmModal?.autoClose ?? true}
        hideClose={confirmModal?.hideClose ?? false}
        actions={renderModalActions()}
        onClose={() => setConfirmModal(null)}
      />
    </>
  );
}
