import type { ReactNode } from 'react';

interface MetricCardProps {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  accent?: string;
  note?: ReactNode;
}

export default function MetricCard({ icon, label, value, accent = '#dc2626', note }: MetricCardProps) {
  return (
    <div style={{
      minWidth: 0,
      padding: '16px 18px',
      background: 'var(--bg)',
      border: '1px solid var(--border)',
      borderRadius: 12,
      boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{label}</span>
        <span style={{ display: 'inline-flex', flexShrink: 0, color: accent }}>{icon}</span>
      </div>
      <div style={{ color: 'var(--text)', fontSize: 30, fontWeight: 800, lineHeight: 1 }}>{value}</div>
      {note && <div style={{ marginTop: 7, color: 'var(--text2)', fontSize: 11, lineHeight: 1.4 }}>{note}</div>}
    </div>
  );
}
