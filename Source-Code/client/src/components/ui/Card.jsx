export function Card({ children, interactive = false, className = '', ...props }) {
  return (
    <section
      className={`ds-card ${interactive ? 'ds-card--interactive' : ''} ${className}`.trim()}
      {...props}
    >
      {children}
    </section>
  );
}

export function CardHeader({ children, className = '' }) {
  return <div className={`ds-card__header ${className}`.trim()}>{children}</div>;
}

export function CardBody({ children, className = '' }) {
  return <div className={`ds-card__body ${className}`.trim()}>{children}</div>;
}

export function CardFooter({ children, className = '' }) {
  return <div className={`ds-card__footer ${className}`.trim()}>{children}</div>;
}
