import React, { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { api } from '../services/api';
import OperationModal from './OperationModal';

const initial = {
  nombre: '',
  tipo_donante: 'PERSONA',
  tipo_documento: 'DNI',
  num_documento: '',
  telefono: '',
  email: ''
};

export default function NewDonor({ onSaved }) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [closeSignal, setCloseSignal] = useState(0);

  async function save(event) {
    event.preventDefault();
    event.stopPropagation();
    setBusy(true);
    setFeedback(null);
    try {
      const result = await api.post('/transactions/donantes', form);
      await onSaved(result.id_donante, form);
      setForm(initial);
      setCloseSignal((v) => v + 1);
    } catch (err) {
      setFeedback({ type: 'error', title: err.title || 'Error al registrar donante', message: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <OperationModal
      title="+ Registrar nuevo donante / empresa"
      busy={busy}
      feedback={feedback}
      closeSignal={closeSignal}
      onOpen={() => setFeedback(null)}
    >
      <form onSubmit={save}>
        <div className="form-section">
          <div className="form-section-title">
            <span className="form-step-badge">1</span>
            <span>Identificación del donante</span>
          </div>
          <div className="form-grid" style={{ marginBottom: 0 }}>
            <label>
              <span className="field-label-row">Tipo de donante</span>
              <select
                value={form.tipo_donante}
                onChange={(e) => setForm({ ...form, tipo_donante: e.target.value })}
              >
                {['PERSONA', 'EMPRESA', 'ONG', 'ESTADO', 'COOPERACION_INT'].map((v) => (
                  <option key={v} value={v}>
                    {v.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="field-label-row">Tipo de documento</span>
              <select
                value={form.tipo_documento}
                onChange={(e) =>
                  setForm({ ...form, tipo_documento: e.target.value, num_documento: '' })
                }
              >
                {['DNI', 'RUC', 'CE', 'PASAPORTE', 'CODIGO_INT'].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="field-label-row">Número de documento</span>
              <input
                required
                placeholder={
                  form.tipo_documento === 'DNI'
                    ? 'Ej. 74281930'
                    : form.tipo_documento === 'RUC'
                    ? 'Ej. 20131370645'
                    : 'Número de documento'
                }
                pattern={
                  form.tipo_documento === 'DNI'
                    ? '[0-9]{8}'
                    : form.tipo_documento === 'RUC'
                    ? '[0-9]{11}'
                    : undefined
                }
                maxLength={25}
                value={form.num_documento}
                onChange={(e) => setForm({ ...form, num_documento: e.target.value })}
              />
            </label>
            <label className="form-field-wide">
              <span className="field-label-row">Nombre completo o razón social</span>
              <input
                required
                maxLength={150}
                placeholder="Ej. Corporación Andina S.A.C. o Ana Lucía Torres"
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              />
            </label>
          </div>
        </div>

        <div className="form-section">
          <div className="form-section-title">
            <span className="form-step-badge">2</span>
            <span>Datos de contacto (opcional)</span>
          </div>
          <div className="form-grid" style={{ marginBottom: 0 }}>
            <label>
              <span className="field-label-row">Teléfono</span>
              <input
                maxLength={20}
                placeholder="Ej. 987 654 321"
                value={form.telefono}
                onChange={(e) => setForm({ ...form, telefono: e.target.value })}
              />
            </label>
            <label>
              <span className="field-label-row">Correo electrónico</span>
              <input
                type="email"
                maxLength={100}
                placeholder="Ej. donaciones@empresa.pe"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </label>
          </div>
        </div>

        <div className="form-footer-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <UserPlus size={16} />
            {busy ? 'Guardando…' : 'Guardar y seleccionar donante'}
          </button>
        </div>
      </form>
    </OperationModal>
  );
}
