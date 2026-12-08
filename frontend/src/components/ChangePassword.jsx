import React, { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { api } from '../services/api';

const passwordFields = [
  { key: 'actual', label: 'Contraseña actual', placeholder: 'Ingresa tu contraseña inicial o actual' },
  { key: 'nueva', label: 'Nueva contraseña', placeholder: 'Mínimo 8 caracteres' },
  { key: 'confirmacion', label: 'Confirmar nueva contraseña', placeholder: 'Repite tu nueva contraseña' }
];

export default function ChangePassword({ onSuccess, onLogout }) {
  const [form, setForm] = useState({ actual: '', nueva: '', confirmacion: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (form.nueva !== form.confirmacion) {
      setError('Las contraseñas nuevas no coinciden.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await api.post('/auth/cambiar-clave', form);
      localStorage.setItem('ayni_token', result.token);
      localStorage.setItem('ayni_user', JSON.stringify(result.user));
      onSuccess(result.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="password-gate">
      <section className="login-card" role="dialog" aria-modal="true" aria-labelledby="password-title">
        <h1 id="password-title">Actualizar Contraseña Personal</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
          Para continuar, reemplaza tu contraseña inicial por una contraseña personal segura.
        </p>
        <form onSubmit={submit}>
          {passwordFields.map(({ key, label, placeholder }) => (
            <label className="form-group" key={key}>
              <span className="field-label-row">{label}</span>
              <input
                type="password"
                placeholder={placeholder}
                autoComplete={key === 'actual' ? 'current-password' : 'new-password'}
                minLength={key === 'actual' ? 1 : 8}
                maxLength={72}
                value={form[key]}
                required
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
            </label>
          ))}
          {error && (
            <p role="alert" className="alert-banner alert-error">
              {error}
            </p>
          )}
          <div className="form-footer-actions" style={{ marginTop: '0.5rem' }}>
            <button className="btn btn-secondary" type="button" onClick={onLogout} disabled={busy}>
              Cerrar sesión
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <KeyRound size={16} />
              {busy ? 'Actualizando…' : 'Guardar contraseña y continuar'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
