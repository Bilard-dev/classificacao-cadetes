import React, { useState } from 'react';
import brasaoApmbb from '../assets/img/brasao_apmbb.png';
import brasaoAsp28 from '../assets/img/brasao_asp28.png';
import {
  STRICT_ROSTER_ONLY,
  formatarRe,
  normalizarReChave
} from '../data/asp28Roster';
import { buscarCadetePorRe } from '../services/asp28Service';
import { isSupabaseAtivo } from '../services/supabaseClient';

const ADMIN_PIN = (import.meta.env.VITE_ADMIN_PIN || 'asp28admin').trim();

export default function LoginAsp28({ onLoginSucesso, onAbrirAdmin }) {
  const [etapa, setEtapa] = useState('re'); // 're' | 'confirmar_nome' | 'admin_pin'
  const [reInput, setReInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [cadeteEncontrado, setCadeteEncontrado] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState('');

  const handleReChange = (val) => {
    const clean = val.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 7);
    if (clean.length === 7) {
      setReInput(`${clean.slice(0, 6)}-${clean.slice(6)}`);
    } else {
      setReInput(clean);
    }
    setErro('');
  };

  const handleVerificarRe = async (e) => {
    e.preventDefault();
    const clean = normalizarReChave(reInput);
    if (clean.length < 6) {
      setErro('Informe seu RE (6 números + dígito verificador, ex: 252612-3 ou 252619-A).');
      return;
    }

    setCarregando(true);
    setErro('');
    try {
      const encontrado = await buscarCadetePorRe(clean);
      if (!encontrado) {
        setErro(
          STRICT_ROSTER_ONLY
            ? 'RE não localizado na Turma Aspirantes 2028. Confira se digitou corretamente (incluindo dígito 0–9 ou A).'
            : 'RE não encontrado na base.'
        );
        return;
      }
      setReInput(formatarRe(encontrado.re));
      setCadeteEncontrado(encontrado);
      setEtapa('confirmar_nome');
    } catch (err) {
      setErro('Erro ao consultar o RE. Tente novamente.');
    } finally {
      setCarregando(false);
    }
  };

  const handleConfirmarAcesso = () => {
    if (!cadeteEncontrado) return;
    onLoginSucesso({
      re: formatarRe(cadeteEncontrado.re),
      qra: cadeteEncontrado.qra || '',
      nome: cadeteEncontrado.nome,
      cia: cadeteEncontrado.cia || '2º CFO · Asp 28',
      nota1Cfo: cadeteEncontrado.nota1Cfo || null,
      pos1Cfo: cadeteEncontrado.pos1Cfo ?? null,
      notaAdmin2Cfo: cadeteEncontrado.notaAdmin2Cfo || null,
      posAdmin2Cfo: cadeteEncontrado.posAdmin2Cfo ?? null,
      cadastradoNaLista: true
    });
  };

  const handleValidarPinAdmin = (e) => {
    e.preventDefault();
    if (pinInput.trim() === ADMIN_PIN) {
      setErro('');
      onAbrirAdmin();
    } else {
      setErro('PIN administrativo incorreto.');
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '14px',
      padding: '20px',
      background: 'linear-gradient(155deg, #0b2447 0%, #0e3568 52%, #19376d 100%)'
    }}>
      <div style={{
        width: '100%',
        maxWidth: '460px',
        background: '#ffffff',
        borderRadius: '22px',
        boxShadow: '0 24px 60px rgba(0, 0, 0, 0.32)',
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.2)'
      }}>
        {/* Cabeçalho Institucional */}
        <div style={{
          padding: '24px 24px 18px',
          background: 'linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%)',
          borderBottom: '1px solid #e2e8f0',
          textAlign: 'center'
        }}>
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '16px', marginBottom: '12px' }}>
            <img src={brasaoApmbb} alt="APMBB" style={{ height: '54px', width: 'auto', objectFit: 'contain' }} />
            <img src={brasaoAsp28} alt="Aspirantes 2028" style={{ height: '54px', width: 'auto', objectFit: 'contain' }} />
          </div>
          <div style={{ fontSize: '11px', fontWeight: '800', letterSpacing: '0.08em', color: '#1d4ed8', textTransform: 'uppercase' }}>
            APMBB · Turma Aspirantes 2028 (2º CFO)
          </div>
          <h1 style={{ margin: '4px 0 6px', fontSize: '21px', fontWeight: '800', color: '#0f172a', fontFamily: 'Bricolage Grotesque, Figtree, sans-serif' }}>
            Conferência Oficial de Notas
          </h1>
          <p style={{ margin: 0, fontSize: '12.5px', color: '#475569', lineHeight: '1.45' }}>
            Importe suas notas do SGE, confira se a média lançada pela Administração está correta e emita seu documento comprobatório em PDF.
          </p>
        </div>

        <div style={{ padding: '22px 24px' }}>
          {etapa === 're' && (
            <form onSubmit={handleVerificarRe} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  Informe seu RE para entrar (sem senha)
                </label>
                <input
                  type="text"
                  autoCapitalize="characters"
                  autoFocus
                  placeholder="Ex: 252612-3 ou 252619-A"
                  value={reInput}
                  onChange={e => handleReChange(e.target.value)}
                  className="ds-input"
                  style={{
                    width: '100%',
                    height: '48px',
                    fontSize: '18px',
                    fontWeight: '800',
                    textAlign: 'center',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    borderRadius: '12px'
                  }}
                />
                <small style={{ display: 'block', marginTop: '6px', fontSize: '11.5px', color: '#64748b', textAlign: 'center' }}>
                  Acesso provisório exclusivo para os 198 Aspirantes 2028.
                </small>
              </div>

              {erro && (
                <div style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  fontSize: '12px',
                  fontWeight: '600'
                }}>
                  {erro}
                </div>
              )}

              <button
                type="submit"
                disabled={carregando}
                className="ds-btn primary"
                style={{
                  width: '100%',
                  height: '46px',
                  fontSize: '14.5px',
                  fontWeight: '700',
                  borderRadius: '12px'
                }}
              >
                {carregando ? 'Localizando RE...' : 'Buscar meu RE →'}
              </button>
            </form>
          )}

          {etapa === 'confirmar_nome' && cadeteEncontrado && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{
                padding: '16px',
                borderRadius: '14px',
                background: '#f8fafc',
                border: '1.5px solid #cbd5e1',
                textAlign: 'center'
              }}>
                <div style={{ fontSize: '11px', fontWeight: '800', color: '#1d4ed8', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '6px' }}>
                  Confirme sua Identidade · RE {formatarRe(cadeteEncontrado.re)}
                </div>
                {cadeteEncontrado.qra && (
                  <div style={{
                    display: 'inline-block',
                    padding: '3px 10px',
                    borderRadius: '999px',
                    background: '#dbeafe',
                    color: '#1e40af',
                    fontSize: '11.5px',
                    fontWeight: '800',
                    marginBottom: '6px'
                  }}>
                    QRA: {cadeteEncontrado.qra}
                  </div>
                )}
                <div style={{ fontSize: '18px', fontWeight: '800', color: '#0f172a', lineHeight: '1.3', marginTop: '2px' }}>
                  {cadeteEncontrado.nome}
                </div>
                <div style={{ fontSize: '12px', color: '#475569', marginTop: '8px' }}>
                  Confirma que este é de fato o seu nome completo?
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <button
                  type="button"
                  onClick={handleConfirmarAcesso}
                  autoFocus
                  className="ds-btn success"
                  style={{
                    width: '100%',
                    height: '48px',
                    fontSize: '14.5px',
                    fontWeight: '800',
                    borderRadius: '12px'
                  }}
                >
                  ✓ Sim, confirmar e acessar
                </button>
                <button
                  type="button"
                  className="ds-btn"
                  onClick={() => {
                    setEtapa('re');
                    setCadeteEncontrado(null);
                    setErro('');
                  }}
                  style={{ width: '100%', height: '42px', borderRadius: '12px', fontSize: '13px' }}
                >
                  ← Não sou eu / Digitar outro RE
                </button>
              </div>
            </div>
          )}

          {etapa === 'admin_pin' && (
            <form onSubmit={handleValidarPinAdmin} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  PIN Administrativo (Gestão Turma Asp 28)
                </label>
                <input
                  type="password"
                  autoFocus
                  placeholder="Digite o PIN administrativo"
                  value={pinInput}
                  onChange={e => {
                    setPinInput(e.target.value);
                    setErro('');
                  }}
                  className="ds-input"
                  style={{ width: '100%', height: '44px', fontSize: '15px', borderRadius: '12px' }}
                />
              </div>
              {erro && (
                <div style={{
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  fontSize: '12px',
                  fontWeight: '600'
                }}>
                  {erro}
                </div>
              )}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="ds-btn"
                  onClick={() => {
                    setEtapa('re');
                    setErro('');
                  }}
                  style={{ borderRadius: '12px', height: '42px' }}
                >
                  ← Voltar
                </button>
                <button
                  type="submit"
                  className="ds-btn primary"
                  style={{ flex: 1, height: '42px', fontWeight: '700', borderRadius: '12px' }}
                >
                  Acessar Painel Admin
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Rodapé discreto */}
        <div style={{
          padding: '12px 24px',
          background: '#f8fafc',
          borderTop: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '11px',
          color: '#64748b',
          flexWrap: 'wrap',
          gap: '8px'
        }}>
          <span>
            {isSupabaseAtivo() ? '🟢 Banco Supabase conectado' : '🟡 Modo local (Supabase aguardando chaves)'}
          </span>
          {etapa !== 'admin_pin' && (
            <button
              type="button"
              className="link"
              onClick={() => {
                setEtapa('admin_pin');
                setErro('');
              }}
              style={{ fontSize: '11px', fontWeight: '700', color: '#475569' }}
            >
              ⚙️ Área Admin
            </button>
          )}
        </div>
      </div>

      <div style={{
        fontSize: '12px',
        color: 'rgba(255, 255, 255, 0.78)',
        textAlign: 'center',
        letterSpacing: '0.02em'
      }}>
        Desenvolvido por <strong style={{ color: '#ffffff' }}>Bilard - Asp 28</strong>
      </div>
    </div>
  );
}
