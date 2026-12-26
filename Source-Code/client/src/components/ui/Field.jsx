import { useId } from 'react';

function FieldShell({ id, label, hint, error, required, children }) {
  return (
    <div className="ds-field">
      {label && (
        <label className="ds-field__label" htmlFor={id}>
          {label}
          {required && (
            <span className="ds-field__required" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {children}
      {error ? (
        <span className="ds-field__error" id={`${id}-error`} role="alert">
          {error}
        </span>
      ) : (
        hint && (
          <span className="ds-field__hint" id={`${id}-hint`}>
            {hint}
          </span>
        )
      )}
    </div>
  );
}

export function Input({
  id: providedId,
  label,
  hint,
  error,
  required = false,
  className = '',
  ...props
}) {
  const autoId = useId();
  const id = providedId || autoId;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <FieldShell id={id} label={label} hint={hint} error={error} required={required}>
      <input
        id={id}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={`ds-control ${error ? 'ds-control--error' : ''} ${className}`.trim()}
        {...props}
      />
    </FieldShell>
  );
}

export function TextArea({
  id: providedId,
  label,
  hint,
  error,
  required = false,
  className = '',
  ...props
}) {
  const autoId = useId();
  const id = providedId || autoId;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <FieldShell id={id} label={label} hint={hint} error={error} required={required}>
      <textarea
        id={id}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={`ds-control ${error ? 'ds-control--error' : ''} ${className}`.trim()}
        {...props}
      />
    </FieldShell>
  );
}

export function Select({
  id: providedId,
  label,
  hint,
  error,
  required = false,
  options = [],
  className = '',
  ...props
}) {
  const autoId = useId();
  const id = providedId || autoId;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <FieldShell id={id} label={label} hint={hint} error={error} required={required}>
      <select
        id={id}
        required={required}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy}
        className={`ds-control ${error ? 'ds-control--error' : ''} ${className}`.trim()}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}
