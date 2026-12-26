export function Spinner({ size = 16, label = 'Loading' }) {
  return (
    <span
      className="ds-spinner"
      role="status"
      aria-label={label}
      style={{ width: size, height: size }}
    />
  );
}

export function Skeleton({ width = '100%', height = '1rem', style }) {
  return (
    <span
      className="ds-skeleton"
      aria-hidden="true"
      style={{ width, height, ...style }}
    />
  );
}

export function LoadingBlock({ message = 'Loading...' }) {
  return (
    <div className="ds-loading-block" role="status" aria-live="polite">
      <Spinner size={24} label={message} />
      <span>{message}</span>
    </div>
  );
}
