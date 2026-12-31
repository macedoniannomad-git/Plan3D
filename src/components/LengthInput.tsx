import { clamp, cmToFtIn, ftInToCm } from '../lib/format';
import type { Units } from '../types';

interface LengthInputProps {
  valueCm: number;
  onChange: (valueCm: number) => void;
  units: Units;
  min?: number;
  max?: number;
  id?: string;
  ariaLabel?: string;
  compact?: boolean;
}

/**
 * Two-part feet and inches input, or a single centimeter input. Values are
 * always stored in centimeters.
 */
export function LengthInput({
  valueCm,
  onChange,
  units,
  min = 0,
  max = 100000,
  id,
  ariaLabel,
  compact = false,
}: LengthInputProps) {
  if (units === 'metric') {
    const display = Math.round(valueCm * 10) / 10;
    return (
      <span className={`length-input ${compact ? 'is-compact' : ''}`}>
        <input
          id={id}
          className="input length-part length-metric"
          type="number"
          inputMode="decimal"
          min={Math.round(min)}
          max={Math.round(max)}
          step={1}
          value={Number.isFinite(display) ? display : 0}
          aria-label={ariaLabel ?? 'Length in centimeters'}
          onChange={(event) => {
            const raw = event.target.valueAsNumber;
            if (Number.isNaN(raw)) return;
            onChange(clamp(raw, min, max));
          }}
        />
        <span className="length-unit">cm</span>
      </span>
    );
  }

  let totalInches = Math.max(0, valueCm / 2.54);
  let ft = Math.floor(totalInches / 12 + 1e-6);
  let inches = Math.round((totalInches - ft * 12) * 10) / 10;
  if (inches >= 12) {
    ft += 1;
    inches = 0;
  }

  const update = (nextFt: number, nextIn: number) => {
    const nextCm = clamp(ftInToCm(nextFt, clamp(nextIn, 0, 11.9)), min, max);
    onChange(Math.round(nextCm * 10) / 10);
  };

  return (
    <span className={`length-input ${compact ? 'is-compact' : ''}`}>
      <input
        id={id}
        className="input length-part"
        type="number"
        inputMode="numeric"
        min={0}
        max={Math.ceil(max / 30.48)}
        step={1}
        value={ft}
        aria-label={ariaLabel ? `${ariaLabel} (feet)` : 'Feet'}
        onChange={(event) => {
          const raw = event.target.valueAsNumber;
          if (Number.isNaN(raw)) return;
          update(Math.max(0, raw), inches);
        }}
      />
      <span className="length-unit">ft</span>
      <input
        className="input length-part"
        type="number"
        inputMode="decimal"
        min={0}
        max={11.9}
        step={0.5}
        value={inches}
        aria-label={ariaLabel ? `${ariaLabel} (inches)` : 'Inches'}
        onChange={(event) => {
          const raw = event.target.valueAsNumber;
          if (Number.isNaN(raw)) return;
          update(ft, raw);
        }}
      />
      <span className="length-unit">in</span>
    </span>
  );
}
