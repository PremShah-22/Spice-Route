import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Catch Google Maps demo-key auth/quota failures and notify App UI (Case A handling)
const notifyGmpQuotaExceeded = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

(window as Window & { gm_authFailure?: () => void }).gm_authFailure = notifyGmpQuotaExceeded;

const originalConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  const joined = args.map((a) => (typeof a === 'string' ? a : String(a))).join(' ');
  if (
    joined.includes('OverQuotaMapError') ||
    joined.includes('QuotaExceededError') ||
    joined.includes('ApiNotActivatedMapError')
  ) {
    notifyGmpQuotaExceeded();
  }
  originalConsoleError(...args);
};

createRoot(document.getElementById('root')!).render(<App />);

