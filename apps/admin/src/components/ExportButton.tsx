import { DownloadSimpleIcon as IconDownload } from '@phosphor-icons/react';
import { useTheme } from '../contexts/ThemeContext';

interface ExportButtonProps {
  onClick: () => void;
  label?: string;
}

export default function ExportButton({ onClick, label = 'Export' }: ExportButtonProps) {
  const { dark } = useTheme();
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', alignItems: 'center', gap: 5,
        padding: '7px 12px',
        background: 'var(--bg2)', color: 'var(--text2)',
        border: `1px solid ${dark ? '#333' : '#e8e8e8'}`,
        borderRadius: 8, fontSize: 12.5, fontWeight: 500,
        cursor: 'pointer',
      }}
    >
      <IconDownload size={13} />
      {label}
    </button>
  );
}
