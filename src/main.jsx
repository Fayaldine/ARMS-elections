import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import './style.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  document.body.innerHTML = '<main style="font-family:Arial,sans-serif;padding:32px;color:#183d2e"><h1>ARMS</h1><p>Le point de montage de l’application est introuvable. Vérifiez le fichier index.html.</p></main>';
} else {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>
  );
}
