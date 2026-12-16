/** Small controls the side panels share: an on/off switch and a number with − and +. */

export function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className={`toggle${on ? ' on' : ''}`} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="toggle-knob" />
      {label}
    </button>
  );
}

export function Num({ label, value, min, max, step, unit, onChange, testid }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void; testid?: string }) {
  const set = (v: number) => onChange(Math.round(Math.max(min, Math.min(max, v)) * 10) / 10);
  return (
    <div className="num" data-testid={testid}>
      <span>{label}</span>
      <div className="num-box">
        <button type="button" className="btn icon" onClick={() => set(value - step)} disabled={value <= min}>
          −
        </button>
        <b>
          {value}
          {unit}
        </b>
        <button type="button" className="btn icon" onClick={() => set(value + step)} disabled={value >= max}>
          +
        </button>
      </div>
    </div>
  );
}
