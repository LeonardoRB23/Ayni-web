import React, { useId } from 'react';
import { Info } from 'lucide-react';

export default function Tooltip({ text, position = 'top', children, className = '' }) {
  const id = useId();
  if (!text) return children;
  return (
    <span className={`ayni-tooltip pos-${position} ${className}`} aria-describedby={id}>
      {children}
      <span id={id} role="tooltip" className="ayni-tooltip-bubble">
        {text}
      </span>
    </span>
  );
}

export function InfoTip({ text, position = 'top', label = 'Más información' }) {
  if (!text) return null;
  return (
    <Tooltip text={text} position={position}>
      <button
        type="button"
        className="info-tip-btn"
        aria-label={label}
        onClick={(e) => e.preventDefault()}
      >
        <Info size={14} aria-hidden="true" />
      </button>
    </Tooltip>
  );
}
