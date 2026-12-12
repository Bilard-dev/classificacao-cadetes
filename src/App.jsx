import React, { Suspense, useState } from 'react';
import LoginAsp28 from './components/LoginAsp28';
import BoletimAsp28App from './components/BoletimAsp28App';

const AdminAsp28Panel = React.lazy(() => import('./components/AdminAsp28Panel'));

const SESSION_KEY = 'asp28_sessao_cadete';

export default function App() {
  const [cadeteSessao, setCadeteSessao] = useState(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const [modoAdmin, setModoAdmin] = useState(false);

  const handleLoginSucesso = (cadete) => {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(cadete));
    } catch {}
    setModoAdmin(false);
    setCadeteSessao(cadete);
  };

  const handleLogout = () => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {}
    setCadeteSessao(null);
    setModoAdmin(false);
  };

  if (modoAdmin) {
    return (
      <Suspense fallback={<div style={{ padding: '48px', textAlign: 'center', color: '#475569', fontWeight: '600' }}>Carregando Painel Administrativo...</div>}>
        <AdminAsp28Panel onSairAdmin={() => setModoAdmin(false)} />
      </Suspense>
    );
  }

  if (!cadeteSessao) {
    return (
      <LoginAsp28
        onLoginSucesso={handleLoginSucesso}
        onAbrirAdmin={() => setModoAdmin(true)}
      />
    );
  }

  return <BoletimAsp28App cadete={cadeteSessao} onLogout={handleLogout} />;
}
