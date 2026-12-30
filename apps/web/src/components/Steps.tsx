export default function Steps({ at }: { at: number }) {
  return (
    <ol className="steps">
      {["Choose a section", "Pick your seats", "Pay", "Get your tickets"].map((name, i) => (
        <li key={name} className={i + 1 === at ? "current" : i + 1 < at ? "done" : ""}>{i + 1}. {name}</li>
      ))}
    </ol>
  );
}
