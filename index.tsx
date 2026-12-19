
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/fonts.css';
import './styles/stats.css';
import './styles/metric-strip.css';
// Before React mounts: a crash in the first render is the one you most
// need to hear about, and the one nobody reports.
import { initErrorReporting } from './services/errorReporting';
import { recoverFromOldBuild } from './utils/oldBuild';

initErrorReporting();
recoverFromOldBuild();


const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}


import { BrowserRouter } from 'react-router-dom';

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);
