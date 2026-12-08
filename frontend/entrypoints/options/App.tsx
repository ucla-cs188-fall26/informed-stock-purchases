import { useEffect, useState } from 'react';
import { BACKEND_URL } from '@/lib/config';
import { DEMO_RECORDED_AT, DEMO_TICKERS } from '@/lib/demo';
import { isDemoMode, setDemoMode } from '@/lib/settings';
import logo from '../../assets/logo.png';

const recordedOn = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(new Date(DEMO_RECORDED_AT));

export function App() {
  const [demo, setDemo] = useState<boolean | null>(null);
  const [status, setStatus] = useState<'checking' | 'ok' | 'down'>('checking');

  useEffect(() => {
    isDemoMode().then(setDemo);
    fetch(`${BACKEND_URL}/health`)
      .then((r) => setStatus(r.ok ? 'ok' : 'down'))
      .catch(() => setStatus('down'));
  }, []);

  const toggle = async (on: boolean) => {
    setDemo(on);
    await setDemoMode(on);
  };

  return (
    <main style={{
      fontFamily: 'system-ui, sans-serif',
      padding: 24,
      maxWidth: 560,
      lineHeight: 1.5,
      color: '#14243d',
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
      }}>
        <img
          src={logo}
          alt="StockLens logo"
          style={{ width: 40, height: 40, objectFit: 'contain' }}
        />
        <h1 style={{ fontSize: 24, color: '#14243d', margin: 0 }}>
          StockLens
        </h1>
      </div>

      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 16 }}>
        <input
          id="demo-mode"
          type="checkbox"
          checked={demo ?? false}
          disabled={demo === null}
          onChange={(e) => toggle(e.target.checked)}
          style={{ marginTop: 4 }}
        />
        <span>
          <strong>Demo mode</strong>
          <br />
          <span style={{ color: '#57606a', fontSize: 13 }}>
            Uses data recorded from the real APIs on {recordedOn} for {DEMO_TICKERS.length} companies. No API keys or
            backend needed. Turn it off to use live data from the backend.
          </span>
        </span>
      </label>

      <p style={{ marginTop: 20 }}>
        Backend ({BACKEND_URL}):{' '}
        <strong>
          {demo ? 'Not used in demo mode' : status === 'checking' ? 'Checking…' : status === 'ok' ? 'Connected' : 'Not reachable'}
        </strong>
      </p>
    </main>
  );
}
