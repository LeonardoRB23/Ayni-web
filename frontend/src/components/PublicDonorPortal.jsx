import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  HeartHandshake,
  Info,
  MapPin,
  PackagePlus,
  Plus,
  Trash2
} from 'lucide-react';
import { api } from '../services/api';
import { CardListSkeleton } from './Skeleton';
import { formatInteger, formatNumber } from '../utils/format';

export default function PublicDonorPortal({ onNavigate, initialSelection = null }) {
  const [view, setView] = useState(() => (initialSelection?.id_acopio ? 'form' : 'directory'));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [donor, setDonor] = useState({
    tipo_donante: 'PERSONA',
    tipo_documento: 'DNI',
    num_documento: '',
    nombre: '',
    telefono: '',
    email: ''
  });
  const [idAcopio, setIdAcopio] = useState(initialSelection?.id_acopio ? String(initialSelection.id_acopio) : '');
  const [modalidad, setModalidad] = useState('DEJA_EN_ACOPIO');
  const [fechaEstimada, setFechaEstimada] = useState('');
  const [idEmergencia, setIdEmergencia] = useState(
    initialSelection?.id_emergencia ? String(initialSelection.id_emergencia) : ''
  );
  const [idAlbergue, setIdAlbergue] = useState(
    initialSelection?.id_albergue ? String(initialSelection.id_albergue) : ''
  );
  const [observaciones, setObservaciones] = useState('');
  const [lotes, setLotes] = useState([{ id_insumo: '', cantidad: '', nro_lote: '', fecha_vencimiento: '' }]);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const todayIso = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    setLoading(true);
    api
      .get('/public/mapa')
      .then((res) => {
        setData(res);
        setLoadError('');
      })
      .catch((err) => setLoadError(err.message || 'No se pudo cargar el directorio público.'))
      .finally(() => setLoading(false));
  }, []);

  const acopios = (data?.puntos || []).filter((p) => p.tipo === 'acopio');
  const albergues = (data?.puntos || []).filter((p) => p.tipo === 'albergue');
  const emergencias = data?.emergencias || [];
  const insumos = data?.insumos || [];

  const updateLot = (idx, patch) =>
    setLotes((rows) => rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)));

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError(null);
    setBusy(true);
    try {
      const res = await api.post('/public/donaciones', {
        donante: donor,
        id_acopio: Number(idAcopio),
        modalidad_entrega: modalidad,
        fecha_estimada_llegada: fechaEstimada || null,
        id_emergencia_destino: idEmergencia ? Number(idEmergencia) : null,
        id_albergue_destino: idAlbergue ? Number(idAlbergue) : null,
        observaciones,
        lotes: lotes.map((l) => ({
          id_insumo: Number(l.id_insumo),
          cantidad: Number(l.cantidad),
          fecha_vencimiento: l.fecha_vencimiento || null
        }))
      });
      setReceipt(res);
      setLotes([{ id_insumo: '', cantidad: '', nro_lote: '', fecha_vencimiento: '' }]);
      setObservaciones('');
      setFechaEstimada('');
    } catch (err) {
      setSubmitError({ title: err.title || 'No se pudo enviar la solicitud', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  const go = (target) => (e) => {
    e.preventDefault();
    onNavigate?.(target);
  };

  return (
    <div className="public-trace" style={{ maxWidth: 1120 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          flexWrap: 'wrap',
          marginBottom: '1.25rem'
        }}
      >
        <a href="#inicio" onClick={go('inicio')} style={{ color: 'var(--accent)', fontWeight: 600 }}>
          ← Volver al inicio
        </a>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <a href="#transparencia" onClick={go('transparencia')} style={{ color: 'var(--accent)', fontWeight: 600 }}>
            Rastrear una donación
          </a>
          <a href="/solicitar-acceso" onClick={go('solicitar-acceso')} style={{ color: 'var(--accent)', fontWeight: 600 }}>
            Registrar mi organización
          </a>
        </div>
      </div>

      <header style={{ marginBottom: '1.25rem' }}>
        <span className="delivery-eyebrow">SOLICITUD DE DONACIÓN · PORTAL PÚBLICO</span>
        <h1 style={{ fontSize: '1.8rem', fontWeight: 800, marginTop: '0.25rem' }}>
          Solicita la entrega de tu donación humanitaria
        </h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
          Ubica el Punto de Acopio más cercano y envía tu solicitud con tus datos de contacto. El gestor del centro coordinará contigo y los insumos recién ingresarán al inventario cuando se verifiquen físicamente.
        </p>
      </header>

      <div
        className="inline-note"
        style={{
          display: 'flex',
          gap: '0.75rem',
          alignItems: 'flex-start',
          background: '#fff6f0',
          borderColor: 'rgba(163, 37, 23, 0.28)'
        }}
      >
        <Info size={20} color="var(--accent)" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>¿Cómo funciona?</strong> Tu formulario genera una <strong>solicitud pendiente de recepción física</strong> que llega directamente al gestor del Centro de Acopio elegido. Ningún insumo se suma al inventario ni al Kardex hasta que entregues los bienes y pasen verificación sanitaria y FEFO.
        </div>
      </div>

      <div className="module-tabs" style={{ marginBottom: '1.25rem' }}>
        <button
          type="button"
          className={`module-tab ${view === 'directory' ? 'active' : ''}`}
          onClick={() => setView('directory')}
        >
          <MapPin size={15} />
          <span>Puntos de acopio y necesidades</span>
          {acopios.length > 0 && <span className="module-tab-badge">{formatInteger(acopios.length)}</span>}
        </button>
        <button
          type="button"
          className={`module-tab ${view === 'form' ? 'active' : ''}`}
          onClick={() => {
            setReceipt(null);
            setView('form');
          }}
        >
          <PackagePlus size={15} />
          <span>Enviar solicitud de donación</span>
        </button>
      </div>

      {loadError && (
        <div role="alert" className="alert-banner alert-error">
          {loadError}
        </div>
      )}

      {view === 'directory' ? (
        <div style={{ display: 'grid', gap: '1.25rem' }}>
          <section className="card">
            <div className="card-header">
              <div>
                <div className="card-title">
                  <MapPin size={18} color="#166b50" />
                  Puntos de Acopio habilitados ({formatInteger(acopios.length)})
                </div>
                <div className="card-subtitle">
                  Selecciona un punto de acopio cercano para registrar tu donación.
                </div>
              </div>
            </div>

            {loading ? (
              <CardListSkeleton count={3} />
            ) : !acopios.length ? (
              <p className="inline-note">
                Aún no hay puntos de acopio públicos habilitados. Vuelve pronto o consulta a tu municipalidad.
              </p>
            ) : (
              <div className="admin-grid">
                {acopios.map((ac) => (
                  <article
                    key={ac.id}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 14,
                      padding: '1rem',
                      background: '#fffdfb',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.5rem'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span className="badge badge-verde">
                        <Building2 size={12} /> {ac.nombre_organizacion}
                      </span>
                      <span className="badge badge-info">{ac.estado}</span>
                    </div>
                    <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>{ac.nombre}</h3>
                    <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                      {ac.direccion} · <strong>{ac.nombre_distrito}</strong>
                    </p>
                    <p className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      Capacidad libre: {formatNumber(ac.capacidad_libre_kg)} kg
                    </p>
                    <div style={{ marginTop: 'auto', paddingTop: '0.5rem' }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ width: '100%' }}
                        onClick={() => {
                          setIdAcopio(String(ac.id));
                          setReceipt(null);
                          setView('form');
                        }}
                      >
                        <HeartHandshake size={16} /> Donar en este acopio
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-header">
              <div>
                <div className="card-title">
                  <AlertTriangle size={18} color="#b3261e" />
                  Necesidades prioritarias en albergues ({formatInteger(albergues.length)})
                </div>
                <div className="card-subtitle">
                  Semáforo de insumos en alerta roja o naranja por albergue y organización responsable.
                </div>
              </div>
            </div>

            {loading ? (
              <CardListSkeleton count={3} />
            ) : !albergues.length ? (
              <p className="inline-note">No hay albergues activos registrados actualmente.</p>
            ) : (
              <div className="admin-grid">
                {albergues.map((al) => (
                  <article
                    key={al.id}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 14,
                      padding: '1rem',
                      background: '#fffdfb',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.5rem'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span className="badge badge-info">
                        <Building2 size={12} /> {al.nombre_organizacion}
                      </span>
                      <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                        {formatInteger(al.aforo_actual)}/{formatInteger(al.capacidad_maxima)} pers.
                      </span>
                    </div>
                    <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>{al.nombre}</h3>
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      {al.direccion} · <strong>{al.nombre_distrito}</strong>
                    </p>
                    {al.necesidades?.length ? (
                      <ul style={{ listStyle: 'none', display: 'grid', gap: '0.35rem', marginTop: '0.25rem' }}>
                        {al.necesidades.slice(0, 5).map((n, i) => (
                          <li
                            key={i}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '0.5rem',
                              fontSize: '0.82rem',
                              padding: '0.35rem 0.55rem',
                              borderRadius: 8,
                              background: n.nivel_semaforo === 'ROJO' ? 'var(--red-bg)' : 'var(--orange-bg)'
                            }}
                          >
                            <span>
                              <strong>{n.nombre_insumo}</strong>
                            </span>
                            <span
                              className={`badge ${
                                n.nivel_semaforo === 'ROJO' ? 'badge-rojo' : 'badge-naranja'
                              }`}
                            >
                              {n.nivel_semaforo || 'ALERTA'} · Falta {formatNumber(n.faltante)} {n.unidad_medida}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p style={{ fontSize: '0.82rem', color: '#166b50' }}>
                        Sin alertas rojas ni naranjas en este momento.
                      </p>
                    )}
                    <div style={{ marginTop: 'auto', paddingTop: '0.5rem' }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ width: '100%' }}
                        onClick={() => {
                          setIdAlbergue(String(al.id));
                          if (al.id_emergencia) setIdEmergencia(String(al.id_emergencia));
                          setReceipt(null);
                          setView('form');
                        }}
                      >
                        Sugerir este albergue en mi donación
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : receipt ? (
        <section className="card" style={{ padding: '2rem', textAlign: 'center' }}>
          <div className="confirm-modal-icon" style={{ marginBottom: '1rem' }}>
            <CheckCircle2 size={40} />
          </div>
          <h2 style={{ fontSize: '1.5rem', marginBottom: '0.4rem' }}>¡Solicitud de donación enviada!</h2>
          <p className="confirm-modal-detail mono" style={{ fontSize: '1.2rem' }}>
            Código {receipt.codigo_acta}
          </p>
          <p style={{ color: 'var(--text-secondary)', maxWidth: 560, margin: '0 auto 1.25rem' }}>
            {receipt.message}
          </p>

          <dl className="confirm-modal-details" style={{ maxWidth: 520, margin: '0 auto 1.5rem' }}>
            <div className="confirm-detail-row">
              <dt>Estado actual</dt>
              <dd><span className="badge badge-naranja">PENDIENTE DE RECEPCIÓN FÍSICA</span></dd>
            </div>
            <div className="confirm-detail-row">
              <dt>Código de solicitud</dt>
              <dd className="mono">{receipt.codigo_acta}</dd>
            </div>
            <div className="confirm-detail-row">
              <dt>Punto de Acopio</dt>
              <dd>{receipt.nombre_acopio}</dd>
            </div>
            <div className="confirm-detail-row">
              <dt>Organización receptora</dt>
              <dd>{receipt.organizacion_acopio}</dd>
            </div>
            <div className="confirm-detail-row">
              <dt>Dirección de entrega física</dt>
              <dd>{receipt.direccion_acopio}</dd>
            </div>
          </dl>

          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={go('transparencia')}>
              Seguir estado de mi código
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setReceipt(null)}>
              Enviar otra solicitud
            </button>
          </div>
        </section>
      ) : (
        <section className="card" style={{ padding: '1.75rem' }}>
          {submitError && (
            <div role="alert" className="alert-banner alert-error">
              <div>
                <strong>{submitError.title}</strong>
                <p>{submitError.message}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="inline-form">
            <div className="form-section">
              <div className="form-section-title">
                <span className="form-step-badge">1</span>
                <span>Tus datos de donante</span>
              </div>
              <div className="form-grid" style={{ marginBottom: 0 }}>
                <label>
                  <span className="field-label-row">Tipo de donante</span>
                  <select
                    value={donor.tipo_donante}
                    onChange={(e) => setDonor({ ...donor, tipo_donante: e.target.value })}
                  >
                    <option value="PERSONA">Persona natural</option>
                    <option value="EMPRESA">Empresa privada</option>
                    <option value="ONG">ONG / Asociación</option>
                    <option value="ESTADO">Entidad estatal</option>
                    <option value="COOPERACION_INT">Cooperación internacional</option>
                  </select>
                </label>

                <label>
                  <span className="field-label-row">Tipo de documento</span>
                  <select
                    value={donor.tipo_documento}
                    onChange={(e) =>
                      setDonor({ ...donor, tipo_documento: e.target.value, num_documento: '' })
                    }
                  >
                    <option value="DNI">DNI</option>
                    <option value="RUC">RUC</option>
                    <option value="CE">CE</option>
                    <option value="PASAPORTE">Pasaporte</option>
                  </select>
                </label>

                <label>
                  <span className="field-label-row">Número de documento</span>
                  <input
                    required
                    placeholder={donor.tipo_documento === 'RUC' ? 'Ej. 20100010724' : 'Ej. 74281930'}
                    pattern={
                      donor.tipo_documento === 'DNI'
                        ? '[0-9]{8}'
                        : donor.tipo_documento === 'RUC'
                        ? '[0-9]{11}'
                        : undefined
                    }
                    value={donor.num_documento}
                    onChange={(e) => setDonor({ ...donor, num_documento: e.target.value })}
                  />
                </label>

                <label className="form-field-wide">
                  <span className="field-label-row">Nombre completo o razón social</span>
                  <input
                    required
                    maxLength={150}
                    placeholder="Ej. Ana Lucía Torres o Corporación Andina S.A.C."
                    value={donor.nombre}
                    onChange={(e) => setDonor({ ...donor, nombre: e.target.value })}
                  />
                </label>

                <label>
                  <span className="field-label-row">Teléfono / WhatsApp de contacto *</span>
                  <input
                    required
                    minLength={6}
                    maxLength={20}
                    placeholder="Ej. 987 654 321"
                    value={donor.telefono}
                    onChange={(e) => setDonor({ ...donor, telefono: e.target.value })}
                  />
                </label>

                <label>
                  <span className="field-label-row">Correo electrónico (opcional)</span>
                  <input
                    type="email"
                    maxLength={100}
                    placeholder="Ej. donante@correo.pe"
                    value={donor.email}
                    onChange={(e) => setDonor({ ...donor, email: e.target.value })}
                  />
                </label>
              </div>
            </div>

            <div className="form-section">
              <div className="form-section-title">
                <span className="form-step-badge">2</span>
                <span>Punto de Acopio y coordinación de entrega</span>
              </div>
              <div className="form-grid" style={{ marginBottom: 0 }}>
                <label className="form-field-wide">
                  <span className="field-label-row">Punto de Acopio destinatario *</span>
                  <select required value={idAcopio} onChange={(e) => setIdAcopio(e.target.value)}>
                    <option value="">Selecciona un Punto de Acopio…</option>
                    {acopios.map((ac) => (
                      <option key={ac.id} value={ac.id}>
                        {ac.nombre} · {ac.nombre_organizacion} ({ac.nombre_distrito})
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <span className="field-label-row">Modalidad de entrega</span>
                  <select value={modalidad} onChange={(e) => setModalidad(e.target.value)}>
                    <option value="DEJA_EN_ACOPIO">Llevaré los bienes al punto de acopio</option>
                    <option value="RECOJO">Solicito coordinar recojo</option>
                  </select>
                </label>

                <label>
                  <span className="field-label-row">Fecha estimada de entrega (opcional)</span>
                  <input
                    type="date"
                    min={todayIso}
                    value={fechaEstimada}
                    onChange={(e) => setFechaEstimada(e.target.value)}
                  />
                </label>

                <label>
                  <span className="field-label-row">Emergencia sugerida (opcional)</span>
                  <select
                    value={idEmergencia}
                    onChange={(e) => {
                      setIdEmergencia(e.target.value);
                      setIdAlbergue('');
                    }}
                  >
                    <option value="">Cualquier emergencia activa</option>
                    {emergencias.map((em) => (
                      <option key={em.id_emergencia} value={em.id_emergencia}>
                        {em.nombre}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <span className="field-label-row">Albergue específico sugerido (opcional)</span>
                  <select
                    value={idAlbergue}
                    onChange={(e) => {
                      setIdAlbergue(e.target.value);
                      const chosen = albergues.find((a) => String(a.id) === e.target.value);
                      if (chosen?.id_emergencia) setIdEmergencia(String(chosen.id_emergencia));
                    }}
                  >
                    <option value="">Según necesidad prioritaria del semáforo</option>
                    {albergues
                      .filter((a) => !idEmergencia || String(a.id_emergencia) === String(idEmergencia))
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.nombre} · {a.nombre_organizacion}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="form-section">
              <div className="form-section-title">
                <span className="form-step-badge">3</span>
                <span>Insumos a donar</span>
              </div>

              {lotes.map((lot, idx) => {
                const selectedIns = insumos.find((i) => String(i.id_insumo) === String(lot.id_insumo));
                return (
                  <div
                    key={idx}
                    className="form-grid"
                    style={{
                      padding: '0.85rem',
                      border: '1px solid var(--border)',
                      borderRadius: 12,
                      background: '#fffaf7',
                      marginBottom: '0.75rem'
                    }}
                  >
                    <label className="form-field-wide">
                      <span className="field-label-row">Insumo</span>
                      <select
                        required
                        value={lot.id_insumo}
                        onChange={(e) => updateLot(idx, { id_insumo: e.target.value })}
                      >
                        <option value="">Selecciona un insumo…</option>
                        {insumos.map((ins) => (
                          <option key={ins.id_insumo} value={ins.id_insumo}>
                            {ins.nombre} ({ins.presentacion}) — {ins.unidad_medida}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      <span className="field-label-row">
                        Cantidad {selectedIns ? `(${selectedIns.unidad_medida})` : ''}
                      </span>
                      <input
                        required
                        type="number"
                        min={selectedIns?.permite_fraccion ? '0.01' : '1'}
                        step={selectedIns?.permite_fraccion ? '0.01' : '1'}
                        placeholder="Ej. 20"
                        value={lot.cantidad}
                        onChange={(e) => updateLot(idx, { cantidad: e.target.value })}
                      />
                    </label>

                    {selectedIns?.es_perecible === 1 && (
                      <label>
                        <span className="field-label-row">Fecha de vencimiento *</span>
                        <input
                          type="date"
                          required
                          min={todayIso}
                          value={lot.fecha_vencimiento}
                          onChange={(e) => updateLot(idx, { fecha_vencimiento: e.target.value })}
                        />
                      </label>
                    )}

                    {lotes.length > 1 && (
                      <div style={{ alignSelf: 'end' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setLotes((rows) => rows.filter((_, i) => i !== idx))}
                        >
                          <Trash2 size={15} /> Quitar
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  setLotes([...lotes, { id_insumo: '', cantidad: '', nro_lote: '', fecha_vencimiento: '' }])
                }
              >
                <Plus size={15} /> Agregar otro insumo
              </button>

              <label style={{ marginTop: '0.85rem' }}>
                <span className="field-label-row">Observaciones (opcional)</span>
                <textarea
                  rows={2}
                  maxLength={255}
                  placeholder="Ej. Entregaré hoy a las 4:00 p. m. en cajas selladas…"
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                />
              </label>
            </div>

            <div className="form-footer-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setView('directory')}>
                Ver puntos de acopio
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy || !acopios.length}>
                <HeartHandshake size={16} />
                {busy ? 'Enviando solicitud…' : 'Enviar solicitud de donación'}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
