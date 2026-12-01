import React, { useState } from "react";
import type { WorkbenchStudio as WorkbenchSetup } from "../../../supabase/functions/_shared/custom-scene";
import { evalMathExpr } from "./customStudioMath";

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

  return (
    <div className="ls-workbench">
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
