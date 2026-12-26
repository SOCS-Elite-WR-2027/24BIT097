export function EmptyState({ icon = '📭', title, description, action }) {
  return (
    <div className="ds-state">
      <span className="ds-state__icon" aria-hidden="true">
        {icon}
      </span>
      <p className="ds-state__title">{title}</p>
      {description && <p className="ds-state__description">{description}</p>}
      {action && <div className="ds-state__action">{action}</div>}
    </div>
  );
}

export function ErrorState({
  icon = '⚠️',
  title = 'Something went wrong',
  description,
  action,
}) {
  return (
    <div className="ds-state ds-state--error" role="alert">
      <span className="ds-state__icon" aria-hidden="true">
        {icon}
      </span>
      <p className="ds-state__title">{title}</p>
      {description && <p className="ds-state__description">{description}</p>}
      {action && <div className="ds-state__action">{action}</div>}
    </div>
  );
}

export function StatusBanner({ tone = 'info', children, onDismiss }) {
  return (
    <div
      className={`ds-banner ds-banner--${tone}`}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <div>{children}</div>
      {onDismiss && (
        <button
          type="button"
          className="ds-btn ds-btn--ghost ds-btn--sm"
          onClick={onDismiss}
          aria-label="Dismiss message"
        >
          ✕
        </button>
      )}
    </div>
  );
}
