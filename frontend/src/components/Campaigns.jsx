import React, { useState } from 'react';
import { Megaphone } from 'lucide-react';
import CatalogSelect from './CatalogSelect';
import ConfirmationModal from './ConfirmationModal';
import OperationModal from './OperationModal';
import { api } from '../services/api';

export const campaignLabels = {
  KIT_ABRIGO: 'Kit de abrigo',
  KIT_HIGIENE: 'Kit de higiene',
  KIT_SALUD: 'Kit de salud'
};

export function campaignName(c) {
  return c.nombre || `${campaignLabels[c.tipo_ayuda] || 'Campaña'} · ${c.dia_operativo}`;
}

export default function Campaigns({ data, maestros, onChange }) {
  const [form, setForm] = useState({
    id_emergencia: maestros?.emergencias?.[0]?.id_emergencia || '',
    tipo_ayuda: 'KIT_ABRIGO',
    nombre: ''
  });
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [closing, setClosing] = useState(null);
  const [signal, setSignal] = useState(0);
  const [createClose, setCreateClose] = useState(0);
  const [closeDoneSignal, setCloseDoneSignal] = useState(0);
  const [confirmModal, setConfirmModal] = useState(null);

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    const submitted = { ...form };
    const emergName =
      maestros?.emergencias?.find((em) => String(em.id_emergencia) === String(submitted.id_emergencia))
        ?.nombre || '';
    try {
      const r = await api.post('/operaciones/campanas', submitted);
      setCreateClose((v) => v + 1);
      setForm({ ...form, nombre: '' });
      await onChange();
      setConfirmModal({
        title: 'Campaña abierta',
        detail: submitted.nombre,
        message: r.message || 'La campaña ya está disponible para registrar entregas.',
        details: [
          { label: 'Emergencia', value: emergName },
          { label: 'Tipo de ayuda', value: campaignLabels[submitted.tipo_ayuda] || submitted.tipo_ayuda },
          { label: 'Estado', value: 'ABIERTO' }
        ]
      });
    } catch (err) {
      setFeedback({ type: 'error', title: err.title || 'Error', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function close() {
    setBusy(true);
    setFeedback(null);
    const target = closing;
    try {
      const r = await api.post(`/operaciones/campanas/${target.id_ciclo}/cerrar`, {});
      setCloseDoneSignal((v) => v + 1);
      setClosing(null);
      await onChange();
      setConfirmModal({
        title: 'Campaña cerrada',
        detail: campaignName(target),
        message: r.message || 'Se conservaron todas las entregas registradas en esta campaña.',
        details: [
          { label: 'Emergencia', value: target.emergencia },
          { label: 'Estado actual', value: 'CERRADA' }
        ]
      });
    } catch (err) {
      setFeedback({ type: 'error', title: err.title || 'Error', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="card panel-card">
        <div className="card-header">
          <div>
            <div className="card-title">
              <Megaphone size={18} color="var(--accent)" />
              Campañas especiales
            </div>
            <div className="card-subtitle">
              Abre una campaña para repartir kits. Al cerrar, dejará de estar disponible para nuevas entregas.
            </div>
          </div>
          <OperationModal
            title="Abrir campaña"
            busy={busy}
            feedback={feedback}
            closeSignal={createClose}
            onOpen={() => setFeedback(null)}
          >
            <form onSubmit={create}>
              <div className="form-section">
                <div className="form-section-title">
                  <span className="form-step-badge">1</span>
                  <span>Configuración de la campaña</span>
                </div>
                <div className="form-grid" style={{ marginBottom: 0 }}>
                  <div className="form-group form-field-wide">
                    <span className="field-label-row">Emergencia asociada</span>
                    <CatalogSelect
                      label="Emergencia"
                      placeholder="Buscar o seleccionar emergencia…"
                      required
                      value={form.id_emergencia}
                      onChange={(e) => setForm({ ...form, id_emergencia: e.target.value })}
                    >
                      <option value="">Selecciona</option>
                      {maestros.emergencias.map((e) => (
                        <option key={e.id_emergencia} value={e.id_emergencia}>
                          {e.nombre}
                        </option>
                      ))}
                    </CatalogSelect>
                  </div>
                  <label>
                    <span className="field-label-row">Tipo de ayuda</span>
                    <select
                      value={form.tipo_ayuda}
                      onChange={(e) => setForm({ ...form, tipo_ayuda: e.target.value })}
                    >
                      {Object.entries(campaignLabels).map(([id, label]) => (
                        <option value={id} key={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <span className="field-label-row">Nombre de la campaña</span>
                    <input
                      required
                      maxLength={150}
                      placeholder="Ej. Kit de abrigo - Campaña Invierno"
                      value={form.nombre}
                      onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                    />
                  </label>
                </div>
              </div>
              <div className="form-footer-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  <Megaphone size={16} />
                  {busy ? 'Abriendo…' : 'Abrir campaña desde hoy'}
                </button>
              </div>
            </form>
          </OperationModal>
        </div>

        <div className="table-wrap">
          {data.length ? (
            <table>
              <thead>
                <tr>
                  <th>Campaña</th>
                  <th>Emergencia</th>
                  <th>Estado</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.id_ciclo}>
                    <td style={{ fontWeight: 600 }}>{campaignName(c)}</td>
                    <td>{c.emergencia}</td>
                    <td>
                      <span className={`badge ${c.estado === 'ABIERTO' ? 'badge-verde' : 'badge-info'}`}>
                        {c.estado === 'ABIERTO' ? 'Abierta' : 'Cerrada'}
                      </span>
                    </td>
                    <td>
                      {c.estado === 'ABIERTO' && (
                        <button
                          className="btn btn-secondary"
                          onClick={() => {
                            setClosing(c);
                            setFeedback(null);
                            setSignal((n) => n + 1);
                          }}
                        >
                          Cerrar campaña
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p style={{ padding: '1rem' }}>No hay campañas en tu zona.</p>
          )}
        </div>

        <OperationModal
          title="Cerrar campaña"
          trigger={false}
          openSignal={signal}
          closeSignal={closeDoneSignal}
          busy={busy}
          feedback={feedback}
        >
          {closing && (
            <>
              <p className="inline-note">
                ¿Cerrar <strong>{campaignName(closing)}</strong>? Se conservarán todas las entregas ya registradas.
              </p>
              <div className="form-footer-actions">
                <button type="button" className="btn btn-primary" disabled={busy} onClick={close}>
                  {busy ? 'Cerrando…' : 'Confirmar cierre'}
                </button>
              </div>
            </>
          )}
        </OperationModal>
      </section>

      <ConfirmationModal
        open={Boolean(confirmModal)}
        title={confirmModal?.title}
        detail={confirmModal?.detail}
        message={confirmModal?.message}
        details={confirmModal?.details}
        onClose={() => setConfirmModal(null)}
      />
    </>
  );
}
