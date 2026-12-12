import React from 'react';
import { Compass, Search, Library, PlugZap } from 'lucide-react';
import { SonoraLogo } from './SonoraLogo.jsx';

export function Sidebar({ activeView, onNavigate, updatesCount }) {
  const items = [
    { id: 'discover', label: 'Discover', icon: Compass },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'library', label: 'Library', icon: Library },
    { id: 'plugins', label: 'Plugins', icon: PlugZap, badge: updatesCount > 0 ? updatesCount : null },
  ];

  return (
    <aside className="sidebar">
      <button
        className="brand-mark"
        style={{ background: 'transparent', padding: 0 }}
        onClick={() => onNavigate('discover')}
        title="Sonora"
      >
        <SonoraLogo size={42} />
      </button>

      <nav className="nav-items">
        {items.map((item) => {
          const Icon = item.icon;
          const active =
            activeView === item.id ||
            ((activeView === 'chart' || activeView === 'recent') && item.id === 'discover') ||
            (activeView === 'playlist' && item.id === 'library');
          return (
            <button
              key={item.id}
              className={`nav-btn ${active ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
              title={item.label}
            >
              <Icon size={20} strokeWidth={active ? 2.4 : 1.9} />
              <span>{item.label}</span>
              {item.badge && <div className="nav-badge">{item.badge}</div>}
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
