import ImportExportActions from './ImportExportActions';

interface ExportButtonProps {
  onClick: () => void;
  label?: string;
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
}

export default function ExportButton({ onClick, label = 'Export', disabled = false, title, ariaLabel }: ExportButtonProps) {
  return <ImportExportActions onExport={onClick} exportLabel={label} exportDisabled={disabled} exportTitle={title} exportAriaLabel={ariaLabel} />;
}
