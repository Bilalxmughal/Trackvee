import { useRef, type ReactNode } from 'react';
import { DownloadSimpleIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import Modal from './Modal';
import { useTheme } from '../contexts/ThemeContext';

interface Props {
  open: boolean;
  title: string;
  description: string;
  file: File | null;
  loading: boolean;
  submitLabel: string;
  loadingLabel: string;
  submitDisabled?: boolean;
  inputReady?: boolean;
  uploadInstructions?: string;
  accept?: string;
  onClose: () => void;
  onDownloadSample: () => void;
  onFileChange: (file: File | null) => void;
  onSubmit: () => void;
  children?: ReactNode;
}

export default function CsvImportModal({
  open, title, description, file, loading, submitLabel, loadingLabel,
  submitDisabled = false, accept = '.csv,text/csv', onClose,
  inputReady,
  uploadInstructions = 'Fill the sample and upload it here.',
  onDownloadSample, onFileChange, onSubmit, children,
}: Props) {
  const { dark } = useTheme();
  const fileRef = useRef<HTMLInputElement>(null);
  const close = () => { if (!loading) onClose(); };
  const mutedBorder = dark ? '#333' : '#e8e8e8';

  return <Modal open={open} title={title} onClose={close} width="min(700px, 96vw)">
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ background: dark ? '#161616' : '#fafafa', border: `1px solid ${dark ? '#222' : '#eee'}`, borderRadius: 10, padding: 16 }}>
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>Step 1 — Download Sample</div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12 }}>{description}</div>
        <button type="button" onClick={onDownloadSample} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', border: `1px solid ${mutedBorder}`, borderRadius: 8, background: dark ? '#1e1e1e' : '#fff', color: 'var(--text)', fontSize: 13, cursor: 'pointer' }}>
          <DownloadSimpleIcon size={14} />Download Sample CSV
        </button>
      </div>

      <div style={{ background: dark ? '#161616' : '#fafafa', border: `1px solid ${dark ? '#222' : '#eee'}`, borderRadius: 10, padding: 16 }}>
        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>Step 2 — Upload CSV File</div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 12 }}>{uploadInstructions}</div>
        <label style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          padding: '24px 16px', border: `2px dashed ${file ? '#dc2626' : (dark ? '#333' : '#ddd')}`,
          borderRadius: 10, cursor: 'pointer', color: file ? '#dc2626' : 'var(--muted)', fontSize: 13,
          background: file ? (dark ? 'rgba(220,38,38,0.05)' : '#fff5f5') : 'transparent',
        }}>
          <UploadSimpleIcon size={16} />{file ? file.name : 'Click to choose CSV file'}
          <input ref={fileRef} type="file" accept={accept} style={{ display: 'none' }} onChange={event => {
            onFileChange(event.target.files?.[0] ?? null);
            event.target.value = '';
          }} />
        </label>
      </div>

      {children}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button type="button" disabled={loading} onClick={close} style={{ padding: '8px 16px', border: `1px solid ${mutedBorder}`, borderRadius: 8, background: 'none', color: 'var(--muted)', fontSize: 13, cursor: loading ? 'default' : 'pointer' }}>Cancel</button>
        <button type="button" onClick={onSubmit} disabled={!(inputReady ?? !!file) || loading || submitDisabled}
          style={{ padding: '8px 18px', background: !(inputReady ?? !!file) || loading || submitDisabled ? '#fca5a5' : '#dc2626', color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: !(inputReady ?? !!file) || loading || submitDisabled ? 'default' : 'pointer' }}>
          {loading ? loadingLabel : submitLabel}
        </button>
      </div>
    </div>
  </Modal>;
}
