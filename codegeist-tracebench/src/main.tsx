import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';
const root = ReactDOM.createRoot(document.getElementById('root')!);
if (__FORGE_BUILD__) {
  root.render(<main className="host-loading" role="status"><h1>Opening your Jira workspace…</h1><p>Waiting for the installed issue panel.</p></main>);
  import('./host/forge').then(module => module.connectForge()).then(host => {
    root.render(<React.StrictMode><App host={host} /></React.StrictMode>);
  }).catch(error => {
    root.render(<main className="host-loading" role="alert"><h1>Jira context is unavailable</h1><p>{error instanceof Error ? error.message : 'Open TraceBench in its installed Jira issue panel.'}</p><button className="button primary" onClick={() => location.reload()}>Try again</button></main>);
  });
} else {
  root.render(<React.StrictMode><App /></React.StrictMode>);
}
