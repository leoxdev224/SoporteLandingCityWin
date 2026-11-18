import React from 'react';
import { createRoot } from 'react-dom/client';
import { Landing } from './pages/Landing';
import { Admin } from './pages/Admin';
import './styles.css';
import './citywin.css';
import './chat-whatsapp.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {window.location.pathname.startsWith('/admin') ? <Admin /> : <Landing />}
  </React.StrictMode>,
);
