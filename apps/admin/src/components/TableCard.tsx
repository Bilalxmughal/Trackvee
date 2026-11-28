import { useTheme } from '../contexts/ThemeContext';

interface TableCardProps {
  children: React.ReactNode;
  style?: React.CSSProperties;
  maxHeight?: string;
}

export default function TableCard({ children, style, maxHeight }: TableCardProps) {
  const { dark } = useTheme();
  return (
    <div style={{ padding: '0 24px 8px', ...style }}>
      <div style={{ borderRadius: 12, border: `1px solid ${dark ? '#222' : '#f0f0f0'}`, overflow: 'hidden' }}>
        <div className="tbl-wrap" style={{ overflowX: 'auto', ...(maxHeight ? { overflowY: 'auto', maxHeight } : {}) }}>
          {children}
        </div>
      </div>
    </div>
  );
}
