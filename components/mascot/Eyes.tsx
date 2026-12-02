/** Two eyes of three 4px squares each. The engine moves the squares between cells. */
export function Eyes() {
  return (
    <div className="mascot-eyes">
      {(["left", "right"] as const).map((side) => (
        <div key={side} className="mascot-eye" data-side={side}>
          <span className="mascot-cell" />
          <span className="mascot-cell" />
          <span className="mascot-cell" />
        </div>
      ))}
    </div>
  );
}
