import type { ReactNode } from 'react';
import { DownloadSimpleIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { useTheme } from '../contexts/ThemeContext';

interface Props {
  onExport?: () => void;
  onImport?: () => void;
  exportLabel?: string;
  importLabel?: string;
  disabled?: boolean;
  exportDisabled?: boolean;
  importDisabled?: boolean;
  exportTitle?: string;
  exportAriaLabel?: string;
  children?: ReactNode;
}

export default function ImportExportActions({
  onExport,
  onImport,
  exportLabel = 'Export',
  importLabel = 'Import',
  disabled = false,
  exportDisabled = false,
  importDisabled = false,
  exportTitle,
  exportAriaLabel,
  children,
}: Props) {
  const { dark } = useTheme();
  const actionStyle = (actionDisabled: boolean) => ({
    display: 'flex', alignItems: 'center', gap: 5, padding: '7px 12px',
    border: `1px solid ${dark ? '#333' : '#e8e8e8'}`, borderRadius: 8,
    background: 'none', color: 'var(--muted)', fontSize: 13,
    cursor: disabled || actionDisabled ? 'default' : 'pointer', opacity: disabled || actionDisabled ? .55 : 1,
  });

  return <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
    {onExport && <button type="button" disabled={disabled || exportDisabled} onClick={onExport} title={exportTitle} aria-label={exportAriaLabel} style={actionStyle(exportDisabled)}>
      <DownloadSimpleIcon size={14} />{exportLabel}
    </button>}
    {onImport && <button type="button" disabled={disabled || importDisabled} onClick={onImport} style={actionStyle(importDisabled)}>
      <UploadSimpleIcon size={14} />{importLabel}
    </button>}
    {children}
  </div>;
}
