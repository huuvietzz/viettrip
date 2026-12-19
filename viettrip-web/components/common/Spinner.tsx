export default function Spinner({ show, className = '' }: { show: boolean; className?: string }) {
  return show ? <span className={`spinner-border spinner-border-sm ${className}`} role="status" aria-hidden="true" /> : null;
}
