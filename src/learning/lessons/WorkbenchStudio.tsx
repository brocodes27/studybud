import React, { useState } from "react";
import type { WorkbenchStudio as WorkbenchSetup } from "../../../supabase/functions/_shared/custom-scene";
import { evalMathExpr } from "./customStudioMath";

const WB_TONES = ["#61e4be", "#5ab2f6", "#f5d47c", "#42d3d8", "#e48d72", "#98a6a8"];

function calculate(expression: string, values: Record<string, number>) {
  try {
    const result = evalMathExpr(expression, values);
    return Number.isFinite(result) ? result : null;
  } catch {
    return null;
  }
}

export function WorkbenchStudio({ studio }: { studio: WorkbenchSetup }) {
  const initial = Object.fromEntries(studio.controls.map(({ id, value }) => [id, String(value)]));
  const [inputs, setInputs] = React.useState(initial);
  const values = Object.fromEntries(studio.controls.map(({ id }) => [id, Number(inputs[id])]));
  const invalid = studio.controls.some(({ id, min, max }) => (
    inputs[id] === "" || !Number.isFinite(values[id]) || values[id] < min || values[id] > max
  ));
  const [error, setError] = useState("");
  const numberFormat = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 8 });
  const calculatedOutputs = studio.outputs.map(({ label, expr, unit }) => ({
    label,
    unit,
    value: invalid ? null : calculate(expr, values),
  }));
  const maxOutputAbs = Math.max(
    1,
    ...calculatedOutputs.map((out) => (out.value !== null ? Math.abs(out.value) : 0)),
  );

  return (
    <div className="ls-workbench">
      <div className="ls-workbench-bars" aria-hidden="true">
        {studio.controls.map((control, idx) => {
          const val = Number.isFinite(values[control.id]) ? values[control.id] : control.value;
          const span = Math.max(1e-6, control.max - control.min);
          const pct = Math.max(4, Math.min(100, Math.round(((val - control.min) / span) * 100)));
          const color = WB_TONES[idx % WB_TONES.length];
          return (
            <div key={control.id} className="ls-wb-bar-item">
              <div className="ls-wb-bar-head">
                <span>{control.label}</span>
                <strong>{numberFormat.format(val)}{control.unit ? ` ${control.unit}` : ""}</strong>
              </div>
              <div className="ls-wb-track">
                <div className="ls-wb-fill" style={{ width: `${pct}%`, background: color }} />
              </div>
            </div>
          );
        })}
        {calculatedOutputs.map((out, idx) => {
          const pct =
            out.value !== null
              ? Math.max(6, Math.min(100, Math.round((Math.abs(out.value) / maxOutputAbs) * 100)))
              : 0;
          const color = WB_TONES[(idx + studio.controls.length) % WB_TONES.length];
          return (
            <div key={`out-${idx}`} className="ls-wb-bar-item is-output">
              <div className="ls-wb-bar-head">
                <span>{out.label}</span>
                <strong>{out.value === null ? "—" : `${numberFormat.format(out.value)}${out.unit ? ` ${out.unit}` : ""}`}</strong>
              </div>
              <div className="ls-wb-track">
                <div className="ls-wb-fill" style={{ width: `${pct}%`, background: color }} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="ls-workbench-grid">
        {studio.controls.map(({ id, label, input, min, max, step, unit }) => (
          <label key={id}>
            <span>{label}{unit && ` (${unit})`}</span>
            <input type={input} value={inputs[id]} min={min} max={max} step={step} onChange={(event) => {
              setInputs({ ...inputs, [id]: event.target.value });
              setError("");
            }} />
            {input === "range" && <output>{inputs[id]}</output>}
          </label>
        ))}
      </div>
      <div className="ls-workbench-actions">
        {studio.actions.map(({ label, update }, index) => (
          <button className="ls-artifact-button" type="button" key={index} disabled={invalid} onClick={() => {
            const next = { ...inputs };
            for (const control of studio.controls) {
              if (!Object.prototype.hasOwnProperty.call(update, control.id)) continue;
              const result = calculate(update[control.id], values);
              if (result === null || result < control.min || result > control.max) {
                setError(`${control.label} needs a result between ${control.min} and ${control.max}.`);
                return;
              }
              next[control.id] = String(result);
            }
            setInputs(next);
            setError("");
          }}>{label}</button>
        ))}
        <button className="ls-artifact-button" type="button" onClick={() => {
          setInputs(initial);
          setError("");
        }}>Reset</button>
      </div>
      <p role="status">{invalid ? "Enter values within the allowed ranges." : error}</p>
      <dl className="ls-workbench-grid" aria-live="polite">
        {studio.outputs.map(({ label, expr, unit }, index) => {
          const result = invalid ? null : calculate(expr, values);
          return (
            <div key={index}>
              <dt>{label}</dt>
              <dd>{result === null ? "—" : `${numberFormat.format(result)}${unit ? ` ${unit}` : ""}`}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
