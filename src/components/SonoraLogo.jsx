import React from 'react';

export function SonoraLogo({ size = 32, showWordmark = false }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
      <img
        src="./sonora-logo.png"
        alt="Sonora"
        width={size}
        height={size}
        style={{
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.24),
          display: 'block',
          flexShrink: 0,
          objectFit: 'cover',
        }}
      />
      {showWordmark && (
        <span style={{ fontWeight: 700, fontSize: '1.15rem', letterSpacing: '-0.03em', color: '#f5f5f7' }}>
          Sonora
        </span>
      )}
    </span>
  );
}
