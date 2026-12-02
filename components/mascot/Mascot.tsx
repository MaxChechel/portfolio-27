"use client";

import { useEffect, useRef } from "react";
import { MascotEngine } from "./engine";
import { Eyes } from "./Eyes";
import { bindInput } from "./input";
import { Status } from "./Status";
import { registerMascot } from "./useMascot";
import "./mascot.css";

/**
 * The mascot: plain DOM on a fixed layer above the page, hidden from
 * assistive tech. React renders it once; the engine animates it.
 */
export default function Mascot() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const engine = new MascotEngine(root);
    engine.start();
    const unbind = bindInput(engine);
    registerMascot(engine);
    return () => {
      registerMascot(null);
      unbind();
      engine.destroy();
    };
  }, []);

  return (
    <div className="mascot-layer" aria-hidden="true">
      <div ref={rootRef} className="mascot" data-form="frame" data-expression="open">
        <div className="mascot-box">
          <Status />
          <div className="mascot-body" />
          <span className="mascot-handle" data-corner="tl" />
          <span className="mascot-handle" data-corner="tr" />
          <span className="mascot-handle" data-corner="bl" />
          <span className="mascot-handle" data-corner="br" />
          <Eyes />
        </div>
      </div>
    </div>
  );
}
