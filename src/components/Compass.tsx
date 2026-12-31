interface CompassProps {
  /** Clockwise rotation of the north needle, in degrees. */
  rotationDeg?: number;
  size?: number;
  className?: string;
  title?: string;
}

/** A small architectural compass. The "N" stays upright while the needle turns. */
export function Compass({ rotationDeg = 0, size = 58, className = '', title = 'North' }: CompassProps) {
  const angle = ((rotationDeg - 90) * Math.PI) / 180;
  const needleLength = 17;
  const labelRadius = 23.5;
  const tipX = 32 + Math.cos(angle) * needleLength;
  const tipY = 32 + Math.sin(angle) * needleLength;
  const tailX = 32 - Math.cos(angle) * (needleLength * 0.82);
  const tailY = 32 - Math.sin(angle) * (needleLength * 0.82);
  const perpX = -Math.sin(angle) * 3.1;
  const perpY = Math.cos(angle) * 3.1;
  const waistX = 32 + Math.cos(angle) * 1.5;
  const waistY = 32 + Math.sin(angle) * 1.5;
  const labelX = 32 + Math.cos(angle) * labelRadius;
  const labelY = 32 + Math.sin(angle) * labelRadius;

  return (
    <div className={`compass ${className}`} style={{ width: size, height: size }} title={title}>
      <svg viewBox="0 0 64 64" width={size} height={size} aria-label="Compass">
        <circle cx="32" cy="32" r="29" className="compass-ring" />
        <circle cx="32" cy="32" r="24.5" className="compass-inner-ring" />
        <line x1="32" y1="3" x2="32" y2="7" className="compass-tick" />
        <line x1="61" y1="32" x2="57" y2="32" className="compass-tick" />
        <line x1="32" y1="61" x2="32" y2="57" className="compass-tick" />
        <line x1="3" y1="32" x2="7" y2="32" className="compass-tick" />
        <polygon
          points={`${tipX},${tipY} ${32 + perpX},${32 + perpY} ${waistX},${waistY} ${32 - perpX},${32 - perpY}`}
          className="compass-north"
        />
        <polygon
          points={`${tailX},${tailY} ${32 + perpX * 0.75},${32 + perpY * 0.75} ${waistX},${waistY} ${32 - perpX * 0.75},${32 - perpY * 0.75}`}
          className="compass-south"
        />
        <circle cx="32" cy="32" r="2.2" className="compass-hub" />
        <text
          x={labelX}
          y={labelY}
          textAnchor="middle"
          dominantBaseline="central"
          className="compass-letter"
        >
          N
        </text>
      </svg>
    </div>
  );
}
