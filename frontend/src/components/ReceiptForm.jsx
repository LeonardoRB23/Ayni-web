import React, { useState } from 'react';
import { PackageCheck } from 'lucide-react';
import { api } from '../services/api';
import OperationModal from './OperationModal';
import { formatNumber } from '../utils/format';

export default function ReceiptForm({ guide, onSuccess }) {
  const [quantities, setQuantities] = useState(() =>
    Object.fromEntries((guide.detalles || []).map((d) => [d.id_det_asignacion, d.cantidad_enviada]))
  );
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [closeSignal, setCloseSignal] = useState(0);

  const totalSent = (guide.detalles || []).reduce((sum, d) => sum + Number(d.cantidad_enviada), 0);
  const totalReceived = (guide.detalles || []).reduce(
    (sum, d) => sum + Number(quantities[d.id_det_asignacion] || 0),
    0
  );
  const missing = Math.max(0, totalSent - totalReceived);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await api.post('/transactions/logistica/confirmar-recepcion', {
        id_asignacion: guide.id_asignacion,
        observacion: note,
        recepciones: guide.detalles.map((d) => ({
          id_det_asignacion: d.id_det_asignacion,
          cantidad_recibida: Number(quantities[d.id_det_asignacion])
        }))
      });
      setCloseSignal((v) => v + 1);
      await onSuccess?.({
        guide,
        totalSent,
        totalReceived,
        missing,
        note
      });
    } catch (error) {
      setFeedback({ type: 'error', title: error.title || 'Error en recepción', message: error.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <OperationModal
      title={'Revisar recepción ' + guide.numero_guia}
      feedback={feedback}
      busy={busy}
      closeSignal={closeSignal}
      onOpen={() => setFeedback(null)}
    >
      <form onSubmit={save}>
        <div className="form-section">
          <div className="form-section-title">
            <span className="form-step-badge">1</span>
            <span>Verificación física en {guide.nombre_albergue}</span>
          </div>
          {guide.detalles.map((d) => (
            <div className="receipt-line" key={d.id_det_asignacion}>
              <div>
                <strong>{d.nombre_insumo}</strong>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                  Lote <span className="mono">{d.nro_lote}</span> · Enviado{' '}
                  <strong className="mono">
                    {formatNumber(d.cantidad_enviada)} {d.unidad_medida}
                  </strong>
                </p>
              </div>
              <label>
                <span className="field-label-row">Cantidad recibida</span>
                <input
                  required
                  type="number"
                  step="any"
                  min="0"
                  max={d.cantidad_enviada}
                  placeholder={`Máx. ${formatNumber(d.cantidad_enviada)}`}
                  value={quantities[d.id_det_asignacion]}
                  onChange={(e) =>
                    setQuantities({ ...quantities, [d.id_det_asignacion]: e.target.value })
                  }
                />
              </label>
            </div>
          ))}
        </div>

        <div className="form-section">
          <div className="form-section-title">
            <span className="form-step-badge">2</span>
            <span>Observaciones de recepción</span>
          </div>
          <label>
            <span className="field-label-row">
              Observación {missing > 0 ? '(obligatoria por merma)' : '(opcional)'}
            </span>
            <textarea
              required={missing > 0}
              rows={2}
              maxLength={255}
              placeholder={
                missing > 0
                  ? 'Describe el motivo de la diferencia o merma en transporte…'
                  : 'Ej. Recepción física 100% conforme en almacén del albergue'
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </div>

        <div className="form-footer-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <PackageCheck size={16} />
            {busy
              ? 'Confirmando…'
              : missing > 0
              ? `Confirmar con merma (-${formatNumber(missing)} u.)`
              : 'Confirmar recepción completa'}
          </button>
        </div>
      </form>
    </OperationModal>
  );
}
