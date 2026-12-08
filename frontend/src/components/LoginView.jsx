import { roleLabels } from '../services/permissions';
import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, UserCheck, AlertTriangle } from 'lucide-react';
import { api } from '../services/api';
import { ScrubVideoBackground } from './ScrubVideoBackground';

export default function LoginView({ onLoginSuccess, onNavigate }) {
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('superadmin@ayni.pe');
  const [password, setPassword] = useState('Ayni2026!');
  const [demoUsers, setDemoUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .get('/auth/demo-users')
      .then((res) => setDemoUsers(res.users || []))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api.post('/auth/login', { email, password });
      localStorage.setItem('ayni_token', res.token);
      localStorage.setItem('ayni_user', JSON.stringify(res.user));
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectDemoUser = (u) => {
    setEmail(u.email);
    setPassword('Ayni2026!');
    setError(null);
  };

  return (
    <div className="login-page">
      <section className="login-welcome">
        <a href="#inicio" className="login-wordmark">Ayni ✳</a>
        <h2>Ayudar está en<br />nuestra naturaleza.</h2>
        <p>Ingresa para coordinar los recursos y acompañar a quienes más lo necesitan.</p>
        <ScrubVideoBackground className="login-llama-video" />
      </section>
      <div className="login-card">
        <a href="#inicio" style={{ display: 'inline-block', color: 'var(--accent)', marginBottom: '1rem' }}>← Volver al inicio</a>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '1.25rem' }}>
          <div className="brand-logo brand-logo--image" style={{ width: 52, height: 52 }}>
            <img
              src={`${import.meta.env.BASE_URL}assets/ayni-logo.jpg`}
              alt="Logo Ayni"
              className="brand-logo-img"
            />
          </div>
          <div>
            <h1 style={{ fontSize: '1.35rem', fontWeight: 800 }}>Te damos la bienvenida</h1>
            <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--accent)' }}>
              Ingresa con tu cuenta de operador.
            </div>
          </div>
        </div>

        {error && (
          <div className="alert-banner alert-error">
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
              <AlertTriangle size={18} />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{error.title}</div>
                <div style={{ fontSize: '0.8rem' }}>{error.message}</div>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group" style={{ marginBottom: '0.9rem' }}>
            <label htmlFor="login-email">Correo institucional</label>
            <input
              id="login-email"
              autoComplete="username"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="operador@ayni.pe"
            />
          </div>

          <div className="form-group" style={{ marginBottom: '1.2rem' }}>
            <label htmlFor="login-password">Contraseña</label>
            <div className="password-field">
            <input
              id="login-password"
              autoComplete="current-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
              <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={showPassword}>
                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%', padding: '0.75rem' }} disabled={loading}>
            <KeyRound size={17} />
            {loading ? 'Ingresando...' : 'Iniciar Sesión en Ayni-web'}
          </button>
        </form>

        <div style={{ marginTop: '1rem', textAlign: 'center', fontSize: '0.88rem' }}>
          <a
            href="/solicitar-acceso"
            onClick={(e) => {
              e.preventDefault();
              onNavigate?.('solicitar-acceso');
            }}
            style={{ color: 'var(--accent)', fontWeight: 600, textDecoration: 'underline' }}
          >
            ¿Tu organización aún no tiene cuenta? Solicita acceso aquí
          </a>
        </div>

        <div style={{ marginTop: '1.5rem', paddingTop: '1.1rem', borderTop: '1px solid var(--border)' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <UserCheck size={15} /> Acceso rápido por rol
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem', maxHeight: 210, overflowY: 'auto' }}>
            {demoUsers.map((u) => (
              <button
                key={u.id_usuario}
                type="button"
                onClick={() => handleSelectDemoUser(u)}
                className="btn btn-secondary"
                aria-pressed={email === u.email}
                style={{
                  justifyContent: 'flex-start',
                  padding: '0.45rem 0.65rem',
                  fontSize: '0.75rem',
                  borderColor: email === u.email ? 'var(--accent)' : 'var(--border)'
                }}
              >
                <div style={{ textAlign: 'left', overflow: 'hidden' }}>
                  <div className="mono" style={{ fontWeight: 700, color: 'var(--accent)', fontSize: '0.68rem' }}>
                    {roleLabels[u.rol] || u.rol}
                  </div>
                  <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {u.nombre_completo}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
