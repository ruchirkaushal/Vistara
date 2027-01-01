import { useState } from "react";
import Field from "./Field.tsx";

// Password box with a Show / Hide button (44px). Rules go in `help`.
export default function PasswordField({ id, label, error, help, value, onChange, onBlur, autoComplete, required = true }: {
  id: string; label: string; error?: string; help?: string; value: string; autoComplete: string; required?: boolean;
  onChange: (v: string) => void; onBlur?: () => void;
}) {
  const [shown, setShown] = useState(false);
  return (
    <Field
      id={id} label={label} error={error} help={help} type={shown ? "text" : "password"} value={value} required={required}
      autoComplete={autoComplete} autoCapitalize="none" spellCheck={false}
      onChange={(e) => onChange(e.target.value)} onBlur={onBlur}
      trailing={<button type="button" className="toggle" aria-pressed={shown} aria-controls={id} onClick={() => setShown(!shown)}>{shown ? "Hide" : "Show"}<span className="sr-only"> password</span></button>}
    />
  );
}
