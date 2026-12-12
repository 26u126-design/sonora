import React from 'react';
import { X, Moon, Square } from 'lucide-react';

const PRESETS = [
  { label: '5m', sec: 300 },
  { label: '15m', sec: 900 },
  { label: '30m', sec: 1800 },
  { label: '1h', sec: 3600 },
];

export function SleepTimerModal({ open, remainingSec, onClose, onStart, onStop }) {
  if (!open) return null;

  const h = Math.floor(remainingSec / 3600);
  const m = Math.floor((remainingSec % 3600) / 60);
  const s = remainingSec % 60;
  const pad = (n) => String(n).padStart(2, '0');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="sleep-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
            <Moon size={18} color="#ff758f" />
            <span>Sleep Timer</span>
          </div>
          <button className="icon-pill-btn" style={{ width: 32, height: 32 }} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <p style={{ color: 'var(--text-secondary)', fontSize: '0.96rem', lineHeight: 1.45 }}>
          {remainingSec > 0 ? 'Preparing for a peaceful interlude in...' : 'Set and doze off. Playback fades smoothly when time ends.'}
        </p>

        <div className="timer-tiles">
          <div>
            <div className="timer-label">Hours</div>
            <div className="timer-tile">{pad(h)}</div>
          </div>
          <div>
            <div className="timer-label">Minutes</div>
            <div className="timer-tile">{pad(m)}</div>
          </div>
          <div>
            <div className="timer-label">Seconds</div>
            <div className="timer-tile">{pad(s)}</div>
          </div>
        </div>

        <div className="chip-row" style={{ justifyContent: 'center', marginBottom: 22 }}>
          {PRESETS.map((p) => (
            <button key={p.label} className="btn-glass" onClick={() => onStart(p.sec)}>
              {p.label}
            </button>
          ))}
        </div>

        {remainingSec > 0 ? (
          <button
            className="btn-primary"
            style={{ background: 'linear-gradient(135deg, #ff3d68, #ff758f)', padding: '12px 28px', margin: '0 auto' }}
            onClick={onStop}
          >
            <Square size={14} fill="#fff" /> Stop Timer
          </button>
        ) : (
          <button className="btn-primary" style={{ padding: '12px 28px', margin: '0 auto' }} onClick={() => onStart(900)}>
            Start 15 Min Timer
          </button>
        )}
      </div>
    </div>
  );
}
