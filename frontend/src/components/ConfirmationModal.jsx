import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2 } from 'lucide-react';

export default function ConfirmationModal({
  open,
  title = 'Operación confirmada',
  message = '',
  detail = '',
  details = [],
  duration = 3800,
  autoClose = true,
  hideClose = false,
  actions = null,
  onClose
}) {
  useEffect(() => {
    if (!open || !autoClose) return undefined;
    const timer = setTimeout(() => {
      onClose?.();
    }, duration);
    return () => clearTimeout(timer);
  }, [open, autoClose, duration, onClose]);

  if (!open) return null;

  const cleanDetails = (details || []).filter(
    (item) => item && item.value !== undefined && item.value !== null && item.value !== ''
  );

  return createPortal(
    <div
      className="confirm-modal-backdrop"
      role="status"
      aria-live="polite"
      onClick={!hideClose ? () => onClose?.() : undefined}
    >
      <div className="confirm-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="confirm-modal-icon" aria-hidden="true">
          <CheckCircle2 size={38} />
        </div>
        <h2 className="confirm-modal-title">{title}</h2>
        {detail && <p className="confirm-modal-detail">{detail}</p>}
        {message && <p className="confirm-modal-message">{message}</p>}

        {cleanDetails.length > 0 && (
          <dl className="confirm-modal-details">
            {cleanDetails.map((item, idx) => (
              <div className="confirm-detail-row" key={idx}>
                <dt>{item.label}</dt>
                <dd className={item.mono ? 'mono' : undefined}>{item.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {actions && <div className="confirm-modal-actions">{actions}</div>}

        {!hideClose && !actions && (
          <div className="confirm-modal-actions">
            <button type="button" className="btn btn-primary" onClick={() => onClose?.()}>
              Entendido
            </button>
          </div>
        )}

        {autoClose && (
          <div className="confirm-modal-progress">
            <div
              className="confirm-modal-progress-bar"
              style={{ animationDuration: `${duration}ms` }}
            />
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
