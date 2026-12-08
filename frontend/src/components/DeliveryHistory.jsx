import React, { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { api } from '../services/api';
import ConfirmationModal from './ConfirmationModal';
import OperationModal from './OperationModal';
import { CardListSkeleton } from './Skeleton';
import { formatInteger } from '../utils/format';

export default function DeliveryHistory({ refreshKey, onSuccess }) {
  const [items, setItems] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selected, setSelected] = useState(null);
  const [signal, setSignal] = useState(0);
  const [closeSignal, setCloseSignal] = useState(0);
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmModal, setConfirmModal] = useState(null);

  async function load() {
    setLoadingList(true);
    try {
      setItems((await api.get('/operaciones/entregas-hoy')).data);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    load();
  }, [refreshKey]);

  async function cancel(event) {
    event.preventDefault();
    setBusy(true);
    setFeedback(null);
    const target = selected;
    const motivo = reason;
    try {
      await api.post('/transactions/distribucion/anular-entrega', {
        id_entrega: target.id_entrega,
        motivo_anulacion: motivo
      });
      setCloseSignal((v) => v + 1);
      setSelected(null);
      await load();
      onSuccess?.();
      setConfirmModal({
        title: 'Entrega anulada',
        detail: `Entrega #${formatInteger(target.id_entrega)}`,
        message: 'Los productos retornaron al inventario y la familia volvió a quedar habilitada.',
        details: [
          { label: 'Familia', value: target.codigo_familia, mono: true },
          { label: 'Tipo de entrega', value: target.tipo_entrega.replaceAll('_', ' ') },
          { label: 'Motivo registrado', value: motivo }
        ]
      });
    } catch (err) {
      setFeedback({ type: 'error', title: err.title || 'Error al anular', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="card panel-card">
        <div className="delivery-history-heading" style={{ flexShrink: 0, marginBottom: '1rem' }}>
          <div>
            <span className="delivery-eyebrow">Actividad del día</span>
            <h2>Entregas válidas de hoy</h2>
            <p>Ayuda entregada a las familias de tu sede.</p>
          </div>
          <span className="delivery-total">
            {formatInteger(items.length)}
            <small>entregas</small>
          </span>
        </div>

        {error && (
          <p role="alert" className="alert-banner alert-error">
            {error}
          </p>
        )}

        {loadingList ? (
          <CardListSkeleton count={4} />
        ) : !items.length ? (
          <p className="inline-note">No hay entregas válidas registradas hoy.</p>
        ) : (
          <div className="delivery-history">
            {items.map((item) => (
              <article className="delivery-entry" key={item.id_entrega}>
                <span className="delivery-check" aria-hidden="true">
                  ✓
                </span>
                <div className="delivery-entry-info">
                  <strong className="mono">{item.codigo_familia}</strong>
                  <span className="delivery-kind">
                    {item.tipo_entrega.replaceAll('_', ' ')} ·{' '}
                    {new Date(item.fecha_entrega).toLocaleTimeString('es-PE', {
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </span>
                  <small className="delivery-valid">
                    Entrega #{formatInteger(item.id_entrega)} confirmada
                  </small>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setSelected(item);
                    setReason('');
                    setFeedback(null);
                    setSignal((s) => s + 1);
                  }}
                >
                  <RotateCcw size={14} /> Anular entrega
                </button>
              </article>
            ))}
          </div>
        )}

        <OperationModal
          title="Anular entrega"
          trigger={false}
          openSignal={signal}
          closeSignal={closeSignal}
          busy={busy}
          feedback={feedback}
        >
          {selected && (
            <form onSubmit={cancel}>
              <p className="inline-note">
                Se revertirá la entrega <strong className="mono">#{formatInteger(selected.id_entrega)}</strong> de la familia{' '}
                <strong className="mono">{selected.codigo_familia}</strong> y los suministros volverán al almacén.
              </p>
              <label>
                <span className="field-label-row">Motivo de anulación</span>
                <textarea
                  required
                  rows={3}
                  maxLength={255}
                  placeholder="Ej. Error al seleccionar familia o duplicación accidental en el turno…"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <div className="form-footer-actions">
                <button type="submit" className="btn btn-danger" disabled={busy}>
                  <RotateCcw size={15} />
                  {busy ? 'Anulando…' : 'Confirmar anulación'}
                </button>
              </div>
            </form>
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
