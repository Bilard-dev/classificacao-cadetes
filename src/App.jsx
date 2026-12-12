import React, { useState } from 'react';
import LoginAsp28 from './components/LoginAsp28';
import BoletimAsp28App from './components/BoletimAsp28App';
import AdminAsp28Panel from './components/AdminAsp28Panel';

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
    return <AdminAsp28Panel onSairAdmin={() => setModoAdmin(false)} />;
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
