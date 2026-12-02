"use client";

import { useEffect, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { config as defaults, type MascotConfig, type MascotConfigKey } from "./config";
import type { Form } from "./engine";
import { EXPRESSION_NAMES, type ExpressionName } from "./expressions";
import { useMascot } from "./useMascot";

/**
 * Development and preview only. Live sliders for every value in config.ts,
 * previews for each expression and form, slow motion, reduced motion and
 * theme. Tuned values persist in localStorage until reset; "Copy config"
 * puts them on the clipboard as config.ts source.
 */

type Field = readonly [key: MascotConfigKey, label: string, min: number, max: number, step: number, unit: string];

const GROUPS: readonly { title: string; fields: readonly Field[] }[] = [
  {
    title: "Walk",
    fields: [
      ["walkSpeed", "Speed", 60, 800, 10, "px/s"],
      ["walkAcceleration", "Acceleration", 400, 8000, 100, "px/s²"],
      ["walkBob", "Bob", 0, 10, 0.5, "px"],
      ["walkStepRate", "Step rate", 1, 14, 0.5, "/s"],
    ],
  },
  {
    title: "Jump",
    fields: [
      ["jumpApex", "Apex", 40, 320, 5, "px"],
      ["airTime", "Air time", 200, 1200, 10, "ms"],
      ["jumpAnticipation", "Anticipation", 0, 200, 5, "ms"],
      ["jumpWidth", "Stretch width", 30, 60, 1, "px"],
      ["jumpHeight", "Stretch height", 60, 96, 1, "px"],
    ],
  },
  {
    title: "Land",
    fields: [
      ["landWidth", "Squash width", 60, 110, 1, "px"],
      ["landHeight", "Squash height", 24, 60, 1, "px"],
      ["landHold", "Squash hold", 0, 200, 5, "ms"],
      ["landTime", "land() time", 0, 800, 10, "ms"],
    ],
  },
  {
    title: "Body spring",
    fields: [
      ["stiffness", "Stiffness", 50, 1200, 10, ""],
      ["damping", "Damping", 2, 80, 1, ""],
    ],
  },
  {
    title: "Eyes",
    fields: [
      ["eyeStiffness", "Stiffness", 100, 3000, 50, ""],
      ["eyeDamping", "Damping", 5, 120, 1, ""],
      ["eyeFollow", "Pointer follow", 0, 6, 0.5, "px"],
      ["blinkInterval", "Blink every", 800, 10000, 100, "ms"],
      ["blinkDuration", "Blink length", 40, 400, 10, "ms"],
    ],
  },
  {
    title: "Form and run",
    fields: [
      ["formChange", "Form change", 0, 1000, 10, "ms"],
      ["runHold", "Run hold", 0, 1500, 10, "ms"],
    ],
  },
];

const STORAGE_KEY = "mascot-tuning";
type Theme = "system" | "light" | "dark";
type Reduced = "system" | "on" | "off";

function readSaved(): Partial<MascotConfig> {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, unknown>;
    const values: Partial<MascotConfig> = {};
    for (const key of Object.keys(defaults) as MascotConfigKey[]) {
      if (typeof saved[key] === "number") values[key] = saved[key];
    }
    return values;
  } catch {
    return {};
  }
}

function readTheme(): Theme {
  const theme = document.documentElement.dataset.theme;
  return theme === "light" || theme === "dark" ? theme : "system";
}

function writeTheme(theme: Theme) {
  const root = document.documentElement;
  if (theme === "system") {
    delete root.dataset.theme;
    localStorage.removeItem("theme");
  } else {
    root.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }
}

function configSource(values: MascotConfig) {
  const lines = (Object.keys(defaults) as MascotConfigKey[]).map((key) => `  ${key}: ${values[key]},`);
  return `export const config = {\n${lines.join("\n")}\n};\n`;
}

// Buttons keep focus off themselves, so Space and Enter go back to the mascot.
const keepFocus = (event: MouseEvent) => event.preventDefault();

export default function TuningPanel() {
  const engine = useMascot();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<MascotConfig>(() => ({ ...defaults, ...readSaved() }));
  const [expression, setExpression] = useState<ExpressionName | null>(null);
  const [slow, setSlow] = useState(false);
  const [reduced, setReduced] = useState<Reduced>("system");
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [copied, setCopied] = useState(false);

  const form = useSyncExternalStore<Form>(
    (listener) => engine?.subscribe(listener) ?? (() => {}),
    () => engine?.getForm() ?? "frame",
    () => "frame",
  );

  useEffect(() => {
    engine?.setConfig(values);
    const changed = Object.fromEntries(
      (Object.keys(defaults) as MascotConfigKey[])
        .filter((key) => values[key] !== defaults[key])
        .map((key) => [key, values[key]]),
    );
    if (Object.keys(changed).length) localStorage.setItem(STORAGE_KEY, JSON.stringify(changed));
    else localStorage.removeItem(STORAGE_KEY);
  }, [engine, values]);

  useEffect(() => {
    engine?.setExpression(expression);
  }, [engine, expression]);

  useEffect(() => {
    engine?.setTimeScale(slow ? 0.25 : 1);
  }, [engine, slow]);

  useEffect(() => {
    engine?.setReducedMotion(reduced === "system" ? null : reduced === "on");
  }, [engine, reduced]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "`" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.activeElement?.matches("input, textarea, select")) return;
      setOpen((value) => !value);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const applyTheme = (next: Theme) => {
    setTheme(next);
    writeTheme(next);
  };

  const copy = async () => {
    await navigator.clipboard.writeText(configSource(values));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  if (!open) {
    return (
      <button
        type="button"
        data-mascot-ignore=""
        onMouseDown={keepFocus}
        onClick={() => setOpen(true)}
        className="fixed top-4 right-4 z-50 rounded-sm border border-line bg-card px-2.5 py-1 font-mono text-mono text-grey hover:text-ink"
      >
        tune `
      </button>
    );
  }

  return (
    <aside
      data-mascot-ignore=""
      aria-label="Mascot tuning"
      className="fixed top-4 right-4 z-50 flex max-h-[calc(100dvh-7rem)] w-76 flex-col overflow-hidden rounded-md border border-line bg-card text-small"
    >
      <header className="flex items-center justify-between border-b border-line px-4 py-3">
        <span className="font-medium">Mascot tuning</span>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => setOpen(false)}
          className="font-mono text-mono text-grey hover:text-ink"
        >
          close `
        </button>
      </header>

      <div className="flex flex-col gap-5 overflow-y-auto px-4 py-4">
        <Section title="Expression">
          <Chips>
            <Chip active={expression === null} onClick={() => setExpression(null)}>
              auto
            </Chip>
            {EXPRESSION_NAMES.map((name) => (
              <Chip key={name} active={expression === name} onClick={() => setExpression(name)}>
                {name}
              </Chip>
            ))}
          </Chips>
        </Section>

        <Section title="Form">
          <Chips>
            <Chip active={form === "frame"} onClick={() => engine?.setForm("frame")}>
              frame
            </Chip>
            <Chip active={form === "terminal"} onClick={() => engine?.setForm("terminal")}>
              terminal
            </Chip>
            <Chip active={false} onClick={() => engine?.run()}>
              run ↵
            </Chip>
          </Chips>
        </Section>

        <Section title="Preview">
          <Chips>
            <Chip active={slow} onClick={() => setSlow((value) => !value)}>
              slow motion ¼
            </Chip>
          </Chips>
          <Row label="Reduced motion">
            <Chips>
              {(["system", "on", "off"] as const).map((value) => (
                <Chip key={value} active={reduced === value} onClick={() => setReduced(value)}>
                  {value}
                </Chip>
              ))}
            </Chips>
          </Row>
          <Row label="Theme">
            <Chips>
              {(["system", "light", "dark"] as const).map((value) => (
                <Chip key={value} active={theme === value} onClick={() => applyTheme(value)}>
                  {value}
                </Chip>
              ))}
            </Chips>
          </Row>
        </Section>

        {GROUPS.map((group) => (
          <Section key={group.title} title={group.title}>
            {group.fields.map(([key, label, min, max, step, unit]) => (
              <label key={key} className="flex flex-col gap-1">
                <span className="flex justify-between text-caption">
                  <span>{label}</span>
                  <span className="font-mono text-mono text-grey tabular-nums">
                    {values[key]}
                    {unit ? ` ${unit}` : ""}
                    {values[key] !== defaults[key] ? " •" : ""}
                  </span>
                </span>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={values[key]}
                  onChange={(event) => setValues({ ...values, [key]: Number(event.target.value) })}
                  className="accent-ink"
                />
              </label>
            ))}
          </Section>
        ))}

        <p className="font-mono text-mono text-grey">
          ← → walk · space jump · enter run · f form · click floor to walk
        </p>
      </div>

      <footer className="flex gap-2 border-t border-line px-4 py-3">
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={copy}
          className="flex-1 rounded-sm bg-ink px-3 py-1.5 text-small font-medium text-ground"
        >
          {copied ? "Copied" : "Copy config"}
        </button>
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => setValues({ ...defaults })}
          className="rounded-sm bg-raised px-3 py-1.5 text-small font-medium"
        >
          Reset
        </button>
      </footer>
    </aside>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="font-mono text-mono-label text-grey uppercase">{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-caption">{label}</span>
      {children}
    </div>
  );
}

function Chips({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-1.5">{children}</div>;
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onMouseDown={keepFocus}
      onClick={onClick}
      className={`rounded-sm border px-2 py-0.5 font-mono text-mono ${
        active ? "border-ink bg-ink text-ground" : "border-line text-ink hover:bg-raised"
      }`}
    >
      {children}
    </button>
  );
}
