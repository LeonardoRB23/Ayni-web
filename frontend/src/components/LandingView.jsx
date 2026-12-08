import PublicMap from './PublicMap';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight, Menu, X } from 'lucide-react';
import { ScrubVideoBackground } from './ScrubVideoBackground';
import { useTypewriter } from '../hooks/useTypewriter';
import './landing.css';

const messages = {
  bienvenida: 'La ayuda llega más lejos cuando nos organizamos. Conectamos recursos, albergues y personas para responder juntos.',
  logistica: 'Cada recurso cuenta. Coordinamos donaciones e inventarios para que la ayuda llegue a donde más se necesita.',
  atencion: 'Las personas primero. Organizamos la atención a familias, los albergues y la reunificación familiar.',
  transparencia: 'Cada entrega tiene una historia. Seguimos el recorrido de los recursos con trazabilidad y auditoría.'
};

export default function LandingView({ onNavigate }) {
  const [topic, setTopic] = useState('bienvenida');
  const [menuOpen, setMenuOpen] = useState(false);
  const landing = useRef(null);
  const { displayed, done } = useTypewriter(messages[topic], 28, 200);
  useEffect(() => {
    const root = landing.current;
    const mapPage = root.querySelector('#mapa');
    function turnPage(event) {
      if (event.target.closest('.territory-companion')) return;
      if (event.ctrlKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const top = mapPage.getBoundingClientRect().top;
      if (event.deltaY > 0 && top > 1) {
        event.preventDefault();
        mapPage.scrollIntoView({ block: 'start' });
      } else if (event.deltaY < 0 && top >= -1 && window.scrollY > 0) {
        event.preventDefault();
        window.scrollTo({ top: 0 });
      }
    }
    root.addEventListener('wheel', turnPage, { passive: false });
    return () => root.removeEventListener('wheel', turnPage);
  }, []);
  useEffect(() => {
    const close = (event) => { if (event.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  const select = (id) => { setTopic(id); setMenuOpen(false); };

  return (
    <div ref={landing} className="ayni-landing">
      <header className="landing-nav">
        <a className="landing-brand" href="#inicio" onClick={() => select('bienvenida')}>Ayni<span aria-hidden="true">✳</span></a>
        <nav aria-label="Navegación principal" className={menuOpen ? 'landing-links is-open' : 'landing-links'}>
          {['logistica', 'atencion'].map((id) => (
            <button type="button" key={id} onClick={() => select(id)} aria-pressed={topic === id}>
              {{ logistica: 'Logística', atencion: 'Atención', transparencia: 'Transparencia' }[id]}
            </button>
          ))}
          <a href="#transparencia">Transparencia</a>
          <a href="/donar" onClick={(e) => { e.preventDefault(); onNavigate?.('donar'); }}>Quiero donar</a>
          <a href="/solicitar-acceso" onClick={(e) => { e.preventDefault(); onNavigate?.('solicitar-acceso'); }}>Registrar organización</a>
          <a className="landing-mobile-access" href="#acceso">Ingresar <ArrowUpRight size={18} /></a>
        </nav>
        <a className="landing-access" href="#acceso">Ingresar a la plataforma <ArrowUpRight size={18} /></a>
        <button type="button" className="landing-menu" aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
      </header>
      <main>
        <section className="landing-hero" aria-labelledby="landing-title">
          <ScrubVideoBackground />
          <div className="landing-intro">
            <p className="landing-eyebrow">PLATAFORMA HUMANITARIA · PERÚ</p>
            <h1 id="landing-title">Ayudar está en<br />nuestra naturaleza.</h1>
            <div className="landing-message">
              <p aria-hidden="true">{displayed}{!done && <span className="landing-cursor">|</span>}</p>
              <span className="landing-sr-only" aria-live="polite">{messages[topic]}</span>
            </div>
            <div className="landing-actions">
              <a className="landing-pill primary" href="/donar" onClick={(e) => { e.preventDefault(); onNavigate?.('donar'); }}>Quiero donar <ArrowUpRight size={16} /></a>
              <a className="landing-pill" href="#mapa">Ver mapa de acopios <ArrowDown size={16} /></a>
            </div>
            <p style={{ marginTop: '1rem', fontSize: '0.9rem' }}>
              <a
                href="/solicitar-acceso"
                onClick={(e) => { e.preventDefault(); onNavigate?.('solicitar-acceso'); }}
                style={{ color: '#fff8ef', textDecoration: 'underline', fontWeight: 600 }}
              >
                ¿Eres una ONG, Municipalidad o Junta Vecinal? Registra tu organización →
              </a>
            </p>
          </div>
          <a className="landing-scroll" href="#mapa">Explorar el territorio <ArrowDown size={16} /></a>
        </section>
        <PublicMap onNavigate={onNavigate} />
      </main>
    </div>
  );
}
