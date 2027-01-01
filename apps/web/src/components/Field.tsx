import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: ReactNode;
  error?: string;
  help?: string;
  trailing?: ReactNode; // e.g. the show/hide button of a password
  inputClassName?: string;
  select?: ReactNode; // when given, a <select> with these options is drawn instead of an input
};

// One form field: visible label, help text, inline error (wine, with a "!" mark and role="alert"), aria wiring.
const Field = forwardRef<HTMLInputElement, Props>(function Field({ id, label, error, help, trailing, select, inputClassName, className = "", ...input }, ref) {
  const describedBy = [help ? id + "-help" : "", error ? id + "-err" : ""].filter(Boolean).join(" ") || undefined;
  const common = { id, className: inputClassName, name: input.name || id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy };
  return (
    <div className={"field" + (error ? " invalid" : "") + (className ? " " + className : "")}>
      <label htmlFor={id}>{label}</label>
      <div className={trailing ? "input-wrap" : undefined}>
        {select ? <select {...(input as object)} {...common}>{select}</select> : <input ref={ref} {...input} {...common} />}
        {trailing}
      </div>
      {help && <p className="help" id={id + "-help"}>{help}</p>}
      {error && <p className="err" id={id + "-err"} role="alert">{error}</p>}
    </div>
  );
});
export default Field;
