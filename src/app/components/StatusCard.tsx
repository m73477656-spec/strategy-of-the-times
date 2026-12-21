interface StatusCardProps {
  title: string;
  value: string;
  description: string;
}

export function StatusCard({
  title,
  value,
  description
}: StatusCardProps) {
  return (
    <article className="status-card">
      <div className="status-card__topline">
        <h3>{title}</h3>
        <span className="status-card__marker" aria-hidden="true">
          —
        </span>
      </div>
      <p className="status-card__value">{value}</p>
      <p className="status-card__description">{description}</p>
    </article>
  );
}
