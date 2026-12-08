import React, { useState } from 'react';
import { AlertTriangle, Building2, CheckCircle2, Send, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';

const orgTypeOptions = [
  { value: 'ONG', label: 'ONG / Asociación sin fines de lucro' },
  { value: 'MUNICIPALIDAD', label: 'Municipalidad' },
  { value: 'ESTADO_CENTRAL', label: 'Entidad del Estado Central' },
  { value: 'COMUNIDAD', label: 'Comunidad / Junta Vecinal / Voluntariado' },
  { value: 'EMPRESA_PRIVADA', label: 'Empresa Privada (RSE / Apoyo Humanitario)' }
];

export default function RequestAccessView({ onNavigate }) {
  const [org, setOrg] = useState({
    nombre: '',
    tipo: 'ONG',
    sin_ruc: false,
    ruc: '',
    telefono: '',
    email: ''
  });
  const [admin, setAdmin] = useState({
    tipo_documento: 'DNI',
    num_documento: '',
    nombres: '',
    apellidos: '',
    email: '',
    password: '',
    confirm_password: ''
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [submitted, setSubmitted] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    if (admin.password !== admin.confirm_password) {
      setError({ title: 'Revisa la contraseña', message: 'Las contraseñas ingresadas no coinciden.' });
      return;
    }
    setBusy(true);
    try {
      const res = await api.post('/public/solicitar-acceso', {
        organizacion: org,
        admin: {
          tipo_documento: admin.tipo_documento,
          num_documento: admin.num_documento,
          nombres: admin.nombres,
          apellidos: admin.apellidos,
          email: admin.email,
          password: admin.password
        }
      });
      setSubmitted({
        ...res,
        orgNombre: org.nombre,
        adminNombre: `${admin.nombres} ${admin.apellidos}`,
        adminEmail: admin.email
      });
    } catch (err) {
      setError({ title: err.title || 'No se pudo enviar la solicitud', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  const go = (target) => (e) => {
    e.preventDefault();
    onNavigate?.(target);
  };

  return (
    <div className="public-trace" style={{ maxWidth: 880 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
        <a href="#inicio" onClick={go('inicio')} style={{ color: 'var(--accent)', fontWeight: 600 }}>
          ← Volver al inicio
        </a>
        <a href="#acceso" onClick={go('login')} style={{ color: 'var(--accent)', fontWeight: 600 }}>
          ¿Ya tienes cuenta aprobada? Iniciar sesión →
        </a>
      </div>

      {submitted ? (
        <section className="card" style={{ padding: '2.25rem', textAlign: 'center' }}>
          <div className="confirm-modal-icon" style={{ marginBottom: '1rem' }}>
            <CheckCircle2 size={40} />
          </div>
          <h1 style={{ fontSize: '1.6rem', marginBottom: '0.5rem' }}>Solicitud enviada para revisión</h1>
          <p style={{ color: 'var(--text-secondary)', maxWidth: 560, margin: '0 auto 1.25rem' }}>
            {submitted.message}
          </p>

          <dl className="confirm-modal-details" style={{ maxWidth: 520, margin: '0 auto 1.5rem' }}>
            <div className="confirm-detail-row">
              <dt>Organización</dt>
              <dd>{submitted.orgNombre}</dd>
            </div>
            <div className="confirm-detail-row">
              <dt>{submitted.es_sin_ruc ? 'Código temporal asignado' : 'RUC registrado'}</dt>
              <dd className="mono">{submitted.ruc_asignado}</dd>
            </div>
            <div className="confirm-detail-row">
              <dt>Primer administrador</dt>
              <dd>{submitted.adminNombre}</dd>
            </div>
            <div className="confirm-detail-row">
              <dt>Correo de acceso</dt>
              <dd className="mono">{submitted.adminEmail}</dd>
            </div>
            <div className="confirm-detail-row">
              <dt>Estado</dt>
              <dd>
                <span className="badge badge-naranja">PENDIENTE DE APROBACIÓN</span>
              </dd>
            </div>
          </dl>

          {submitted.es_sin_ruc && (
            <p className="inline-note" style={{ maxWidth: 520, margin: '0 auto 1.5rem' }}>
              Al registrarse sin RUC, el equipo de gobernanza de Ayni Web realizará una validación manual antes de activar su acceso.
            </p>
          )}

          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={go('inicio')}>
              Ir a la página principal
            </button>
            <button type="button" className="btn btn-secondary" onClick={go('login')}>
              Ir a Iniciar Sesión
            </button>
          </div>
        </section>
      ) : (
        <section className="card" style={{ padding: '1.75rem 2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '1.25rem' }}>
            <div className="brand-logo" style={{ width: 46, height: 46 }}>
              <Building2 size={22} />
            </div>
            <div>
              <h1 style={{ fontSize: '1.45rem', fontWeight: 800 }}>Solicitar acceso para tu organización</h1>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                Registra tu ONG, municipalidad, entidad o junta vecinal para sumarte a la red humanitaria Ayni Web.
              </p>
            </div>
          </div>

          {error && (
            <div role="alert" className="alert-banner alert-error">
              <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'flex-start' }}>
                <AlertTriangle size={20} />
                <div>
                  <strong>{error.title}</strong>
                  <p style={{ marginTop: '0.15rem' }}>{error.message}</p>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="inline-form">
            <div className="form-section">
              <div className="form-section-title">
                <span className="form-step-badge">1</span>
                <span>Datos de la Organización</span>
              </div>

              <div className="form-grid" style={{ marginBottom: 0 }}>
                <label className="form-field-wide">
                  <span className="field-label-row">Nombre de la organización</span>
                  <input
                    required
                    maxLength={150}
                    placeholder="Ej. Junta Vecinal Quebrada Carossio o Fundación Solidaridad Perú"
                    value={org.nombre}
                    onChange={(e) => setOrg({ ...org, nombre: e.target.value })}
                  />
                </label>

                <label className="form-field-wide">
                  <span className="field-label-row">Tipo de organización</span>
                  <select
                    required
                    value={org.tipo}
                    onChange={(e) => setOrg({ ...org, tipo: e.target.value })}
                  >
                    {orgTypeOptions.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-field-wide form-checkbox-field" style={{ minHeight: 'auto', padding: '0.5rem 0.75rem', background: '#fff7f2', border: '1px solid var(--border)', borderRadius: 10 }}>
                  <input
                    type="checkbox"
                    checked={org.sin_ruc}
                    onChange={(e) =>
                      setOrg({
                        ...org,
                        sin_ruc: e.target.checked,
                        ruc: e.target.checked ? '' : org.ruc,
                        tipo: e.target.checked ? 'COMUNIDAD' : org.tipo
                      })
                    }
                  />
                  <span>
                    <strong>Somos junta vecinal / voluntariado sin RUC</strong> — se generará un código interno temporal para validación manual.
                  </span>
                </label>

                {!org.sin_ruc && (
                  <label>
                    <span className="field-label-row">RUC (11 dígitos)</span>
                    <input
                      required
                      maxLength={11}
                      pattern="(10|20)[0-9]{9}"
                      placeholder="Ej. 20135890031"
                      value={org.ruc}
                      onChange={(e) => setOrg({ ...org, ruc: e.target.value.replace(/\D/g, '') })}
                    />
                  </label>
                )}

                <label>
                  <span className="field-label-row">Teléfono de contacto</span>
                  <input
                    maxLength={20}
                    placeholder="Ej. 987 654 321 o (01) 265-8783"
                    value={org.telefono}
                    onChange={(e) => setOrg({ ...org, telefono: e.target.value })}
                  />
                </label>

                <label>
                  <span className="field-label-row">Correo institucional (opcional)</span>
                  <input
                    type="email"
                    maxLength={100}
                    placeholder="Ej. contacto@tuorganizacion.org.pe"
                    value={org.email}
                    onChange={(e) => setOrg({ ...org, email: e.target.value })}
                  />
                </label>
              </div>
            </div>

            <div className="form-section">
              <div className="form-section-title">
                <span className="form-step-badge">2</span>
                <span>Datos del Primer Administrador de la Organización</span>
              </div>

              <div className="form-grid" style={{ marginBottom: 0 }}>
                <label>
                  <span className="field-label-row">Tipo de documento</span>
                  <select
                    value={admin.tipo_documento}
                    onChange={(e) =>
                      setAdmin({ ...admin, tipo_documento: e.target.value, num_documento: '' })
                    }
                  >
                    <option value="DNI">DNI</option>
                    <option value="CE">Carné de Extranjería (CE)</option>
                    <option value="PASAPORTE">Pasaporte</option>
                  </select>
                </label>

                <label>
                  <span className="field-label-row">Número de documento</span>
                  <input
                    required
                    maxLength={admin.tipo_documento === 'DNI' ? 8 : 25}
                    pattern={admin.tipo_documento === 'DNI' ? '[0-9]{8}' : undefined}
                    placeholder={admin.tipo_documento === 'DNI' ? 'Ej. 74281930' : 'Número de documento'}
                    value={admin.num_documento}
                    onChange={(e) => setAdmin({ ...admin, num_documento: e.target.value })}
                  />
                </label>

                <label>
                  <span className="field-label-row">Nombres</span>
                  <input
                    required
                    maxLength={100}
                    placeholder="Ej. María Elena"
                    value={admin.nombres}
                    onChange={(e) => setAdmin({ ...admin, nombres: e.target.value })}
                  />
                </label>

                <label>
                  <span className="field-label-row">Apellidos</span>
                  <input
                    required
                    maxLength={100}
                    placeholder="Ej. Quispe Mamani"
                    value={admin.apellidos}
                    onChange={(e) => setAdmin({ ...admin, apellidos: e.target.value })}
                  />
                </label>

                <label className="form-field-wide">
                  <span className="field-label-row">Correo electrónico de acceso</span>
                  <input
                    required
                    type="email"
                    maxLength={100}
                    placeholder="Ej. coordinacion@organizacion.pe"
                    value={admin.email}
                    onChange={(e) => setAdmin({ ...admin, email: e.target.value })}
                  />
                </label>

                <label>
                  <span className="field-label-row">Contraseña</span>
                  <input
                    required
                    type="password"
                    minLength={8}
                    maxLength={72}
                    placeholder="Mínimo 8 caracteres"
                    value={admin.password}
                    onChange={(e) => setAdmin({ ...admin, password: e.target.value })}
                  />
                </label>

                <label>
                  <span className="field-label-row">Confirmar contraseña</span>
                  <input
                    required
                    type="password"
                    minLength={8}
                    maxLength={72}
                    placeholder="Repite la contraseña"
                    value={admin.confirm_password}
                    onChange={(e) => setAdmin({ ...admin, confirm_password: e.target.value })}
                  />
                </label>
              </div>
            </div>

            <div className="inline-note" style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
              <ShieldCheck size={18} color="var(--accent)" style={{ flexShrink: 0 }} />
              <span>
                Una vez aprobada tu solicitud por el equipo de gobernanza de Ayni Web, podrás iniciar sesión para gestionar tus operadores, albergues y puntos de acopio.
              </span>
            </div>

            <div className="form-footer-actions">
              <button type="button" className="btn btn-secondary" onClick={go('inicio')} disabled={busy}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <Send size={16} />
                {busy ? 'Enviando solicitud…' : 'Enviar solicitud de acceso'}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
