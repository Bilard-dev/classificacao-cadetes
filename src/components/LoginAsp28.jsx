import React, { useState } from 'react';
import brasaoApmbb from '../assets/img/brasao_apmbb.png';
import brasaoAsp28 from '../assets/img/brasao_asp28.png';
import {
  STRICT_ROSTER_ONLY,
  formatarRe,
  normalizarReChave,
  nomesConferem
} from '../data/asp28Roster';
import { buscarCadetePorRe } from '../services/asp28Service';
import { isSupabaseAtivo } from '../services/supabaseClient';

const ADMIN_PIN = (import.meta.env.VITE_ADMIN_PIN || 'asp28admin').trim();

function mascararNome(nome) {
  if (!nome) return '';
  return nome
    .split(/\s+/)
    .filter(Boolean)
    .map(parte => {
      if (parte.length <= 2) return parte;
      return parte[0] + '*'.repeat(Math.min(5, parte.length - 1));
    })
    .join(' ');
}

export default function LoginAsp28({ onLoginSucesso, onAbrirAdmin }) {
  const [etapa, setEtapa] = useState('re'); // 're' | 'nome' | 'admin_pin'
  const [reInput, setReInput] = useState('');
  const [nomeInput, setNomeInput] = useState('');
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
      setErro('Informe o RE completo (ex: 252612-3 ou 252619-A).');
      return;
    }

    setCarregando(true);
    setErro('');
    try {
      const encontrado = await buscarCadetePorRe(clean);
      if (!encontrado && STRICT_ROSTER_ONLY) {
        setErro('RE não localizado na lista oficial da Turma Aspirantes 2028. Confira se digitou o dígito verificador correto (0-9 ou A).');
        return;
      }
      if (encontrado) {
        setReInput(formatarRe(encontrado.re));
      }
      setCadeteEncontrado(encontrado);
      setNomeInput('');
      setEtapa('nome');
    } catch (err) {
      setErro('Erro ao consultar o RE. Tente novamente.');
    } finally {
      setCarregando(false);
    }
  };

  const handleConfirmarNome = (e) => {
    e.preventDefault();
    const nomeTrim = nomeInput.trim();
    if (nomeTrim.length < 5) {
      setErro('Digite seu nome completo para confirmar sua identidade.');
      return;
    }

    if (cadeteEncontrado) {
      if (!nomesConferem(nomeTrim, cadeteEncontrado.nome)) {
        setErro('O nome completo informado não confere com o RE cadastrado. Verifique e tente novamente.');
        return;
      }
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
      return;
    }

    // Modo provisório (somente caso STRICT_ROSTER_ONLY seja desativado)
    onLoginSucesso({
      re: formatarRe(reInput),
      qra: '',
      nome: nomeTrim.toUpperCase(),
      cia: '2º CFO · Asp 28',
      nota1Cfo: null,
      pos1Cfo: null,
      notaAdmin2Cfo: null,
      posAdmin2Cfo: null,
      cadastradoNaLista: false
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
      alignItems: 'center',
      justifyContent: 'center',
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
            Compare suas notas do SGE com a média publicada pela Administração e emita seu documento comprobatório em PDF.
          </p>
        </div>

        <div style={{ padding: '22px 24px' }}>
          {etapa === 're' && (
            <form onSubmit={handleVerificarRe} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  1. Informe seu RE (Registro Estatístico)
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
                    height: '46px',
                    fontSize: '17px',
                    fontWeight: '700',
                    textAlign: 'center',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    borderRadius: '12px'
                  }}
                />
                <small style={{ display: 'block', marginTop: '5px', fontSize: '11.5px', color: '#64748b' }}>
                  Digite os 6 números + dígito verificador (0–9 ou A).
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
                  height: '44px',
                  fontSize: '14px',
                  fontWeight: '700',
                  borderRadius: '12px'
                }}
              >
                {carregando ? 'Verificando RE...' : 'Avançar →'}
              </button>
            </form>
          )}

          {etapa === 'nome' && (
            <form onSubmit={handleConfirmarNome} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{
                padding: '10px 12px',
                borderRadius: '12px',
                background: cadeteEncontrado ? '#ecfdf5' : '#eff6ff',
                border: `1px solid ${cadeteEncontrado ? '#a7f3d0' : '#bfdbfe'}`,
                fontSize: '12px',
                color: cadeteEncontrado ? '#065f46' : '#1e40af'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                  <strong>RE: {formatarRe(reInput)}</strong>
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      setEtapa('re');
                      setErro('');
                    }}
                    style={{ fontSize: '11.5px', fontWeight: '700', color: '#1d4ed8' }}
                  >
                    Alterar RE
                  </button>
                </div>
                {cadeteEncontrado ? (
                  <div>
                    ✓ RE localizado na Turma Asp 28 ({mascararNome(cadeteEncontrado.nome)}).
                  </div>
                ) : (
                  <div>
                    ℹ️ RE ainda não pré-cadastrado na lista base. Informe seu nome completo para acessar provisoriamente.
                  </div>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  2. Confirme seu Nome Completo
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder="Digite seu nome completo sem abreviações"
                  value={nomeInput}
                  onChange={e => {
                    setNomeInput(e.target.value);
                    setErro('');
                  }}
                  className="ds-input"
                  style={{
                    width: '100%',
                    height: '44px',
                    fontSize: '14px',
                    fontWeight: '600',
                    textTransform: 'uppercase',
                    borderRadius: '12px'
                  }}
                />
                <small style={{ display: 'block', marginTop: '5px', fontSize: '11.5px', color: '#64748b' }}>
                  Validação de segurança para garantir que somente você acesse sua conferência.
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

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="ds-btn"
                  onClick={() => {
                    setEtapa('re');
                    setErro('');
                  }}
                  style={{ borderRadius: '12px', height: '44px' }}
                >
                  ← Voltar
                </button>
                <button
                  type="submit"
                  className="ds-btn primary"
                  style={{ flex: 1, height: '44px', fontSize: '14px', fontWeight: '700', borderRadius: '12px' }}
                >
                  Confirmar e Entrar ✓
                </button>
              </div>
            </form>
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
    </div>
  );
}
