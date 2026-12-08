import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

export default function OperationModal({ title, feedback, busy, openSignal = 0, closeSignal = 0, onOpen, trigger = true, children }) {
  const dialog = useRef(null);
  const heading = useId();
  const open = () => {
    onOpen?.();
    dialog.current.showModal();
    const target = window.matchMedia('(pointer: coarse)').matches ? 'h2' : 'input, select, textarea';
    dialog.current.querySelector(target)?.focus({preventScroll:true});
  };
  useEffect(() => {
    if (openSignal) open();
  }, [openSignal]);
  useEffect(() => { if (closeSignal) dialog.current?.close(); }, [closeSignal]);
  return <>
    {trigger && <button type="button" className="btn btn-primary" onClick={open}>{title}</button>}
    {createPortal(
      <dialog ref={dialog} className="operation-modal" aria-labelledby={heading}
        onCancel={event => { if (busy) event.preventDefault(); }}>
        <header className="operation-modal-header">
          <h2 id={heading} tabIndex={-1}>{title}</h2>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => dialog.current.close()} aria-label="Cerrar formulario">Cerrar ×</button>
        </header>
        <div className="operation-modal-body">
          {feedback && <div role="status" className={`alert-banner ${feedback.type === 'error' ? 'alert-error' : 'alert-success'}`}>
            <div><strong>{feedback.title}</strong><p>{feedback.message}</p></div>
          </div>}
          {children}
        </div>
      </dialog>, document.body)}
  </>;
}
