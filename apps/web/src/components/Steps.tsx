const NAMES = ["Choose a section", "Pick your seats", "Pay", "Get your tickets"];

// Four pills on desktop; on a phone one line ("Step 2 of 4") and a thin progress bar.
export default function Steps({ at }: { at: number }) {
  return (
    <nav className="steps-wrap" aria-label="Booking progress">
      <p className="steps-mobile">Step {at} of 4 · {NAMES[at - 1]}</p>
      <div className="steps-bar" aria-hidden="true"><i style={{ width: `${(at / 4) * 100}%` }} /></div>
      <ol className="steps">
        {NAMES.map((name, i) => (
          <li key={name} className={i + 1 === at ? "current" : i + 1 < at ? "done" : ""} aria-current={i + 1 === at ? "step" : undefined}>{i + 1}. {name}</li>
        ))}
      </ol>
    </nav>
  );
}
