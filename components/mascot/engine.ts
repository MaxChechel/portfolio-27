import { config as defaults, type MascotConfig } from "./config";
import {
  assignCells,
  CELL_PITCH,
  expressionCells,
  type EyeCells,
  type ExpressionName,
} from "./expressions";
import {
  clamp,
  createSpring,
  jumpPhysics,
  lerp,
  settle,
  snap,
  stepSpring,
  type Spring,
} from "./physics";

export type Form = "frame" | "terminal";

const BODY = 60;
/** Half a corner handle: the body stands this far above the floor so the handles rest on the line. */
const HANDLE_REST = 3.5;
/** Eye centres sit at 46% of the body height, from the top. */
const EYE_HEIGHT = 0.46;
const SUBSTEP = 1 / 240;
const MAX_FRAME = 1 / 20;
/** Below this speed (px/s) the mascot counts as standing. */
const MOVING = 30;
/** A Space press this close (ms) before landing jumps again on touchdown. */
const JUMP_BUFFER = 150;
/** Reduced motion: fade time (ms) and distance (px) per arrow press. */
const FADE = 140;
const REDUCED_STEP = 120;
/** Where the mascot starts: under the first card on Home. */
const START_X = 168;
const DROP_HEIGHT = 120;

type Square = { el: HTMLElement; x: Spring; y: Spring; written: string };

export class MascotEngine {
  readonly config: MascotConfig = { ...defaults };

  private root: HTMLElement;
  private box: HTMLElement;
  private statusEl: HTMLElement;
  private eyesEl: HTMLElement;
  private squares: Square[];

  // Body position: x is the body centre in viewport px, y the height above the floor.
  private x = 0;
  private y = 0;
  private vx = 0;
  private vy = 0;
  private grounded = true;
  private facing: 1 | -1 = 1;
  private minX = 0;
  private maxX = 0;
  private floorBottom = 0;

  private w = createSpring(BODY);
  private h = createSpring(BODY);
  private lookX = createSpring(0);
  private lookY = createSpring(0);
  private stepPhase = 0;

  private held = { left: false, right: false, last: 1 as 1 | -1 };
  private walkTarget: number | null = null;
  private pointer: { x: number; y: number } | null = null;

  private anticipating = false;
  private squashing = false;
  private landing = false;
  private blinking = false;
  private running = false;
  private fading = false;
  private fadeTarget = 0;
  private runCommand = "run()";
  private jumpQueuedAt = -Infinity;

  private baseForm: Form = "frame";
  private expressionOverride: ExpressionName | null = null;
  private expression: ExpressionName | null = null;
  private expressionFacing: 1 | -1 = 1;

  timeScale = 1;
  private reducedOverride: boolean | null = null;
  private reducedQuery: MediaQueryList;

  private raf = 0;
  private last = 0;
  private started = false;
  private timers = new Set<number>();
  private blinkTimer = 0;
  private landTimers: number[] = [];
  private fadeTimer = 0;
  private written = { transform: "", width: "", height: "", look: "", status: "" };
  private listeners = new Set<() => void>();

  constructor(root: HTMLElement) {
    this.root = root;
    this.box = root.querySelector<HTMLElement>(".mascot-box")!;
    this.statusEl = root.querySelector<HTMLElement>(".mascot-status")!;
    this.eyesEl = root.querySelector<HTMLElement>(".mascot-eyes")!;
    this.squares = Array.from(root.querySelectorAll<HTMLElement>(".mascot-cell"), (el) => ({
      el,
      x: createSpring(0),
      y: createSpring(0),
      written: "",
    }));
    this.reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  }

  // Lifecycle

  start() {
    this.started = true;
    this.measure();
    const width = this.maxX - this.minX + BODY;
    this.x = this.minX - BODY / 2 + Math.min(START_X, width / 2);
    this.reducedQuery.addEventListener("change", this.onReducedChange);
    this.applyMotionPreference();
    this.updateExpression();
    this.squares.forEach((square) => {
      snap(square.x);
      snap(square.y);
    });
    if (!this.isReduced()) {
      // Drop onto the floor on first load.
      this.grounded = false;
      this.y = DROP_HEIGHT;
      this.vy = 0;
    }
    this.render();
    this.root.style.opacity = "1";
    this.scheduleBlink();
    this.wake();
  }

  destroy() {
    this.started = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers.clear();
    window.clearTimeout(this.blinkTimer);
    this.reducedQuery.removeEventListener("change", this.onReducedChange);
    this.listeners.clear();
  }

  /** Reads the floor's bounds. Call on resize. */
  measure() {
    const floor = document.querySelector<HTMLElement>("[data-mascot-floor]");
    const rect = floor?.getBoundingClientRect();
    const left = rect ? rect.left : 24;
    const right = rect ? rect.right : window.innerWidth - 24;
    this.minX = left + BODY / 2;
    this.maxX = Math.max(this.minX, right - BODY / 2);
    // The floor element is the 1px line; its top edge is the ground.
    const ground = rect ? rect.top : window.innerHeight - 36;
    this.floorBottom = ground - HANDLE_REST;
    this.x = clamp(this.x, this.minX, this.maxX);
    if (this.walkTarget !== null) this.walkTarget = clamp(this.walkTarget, this.minX, this.maxX);
    this.wake();
  }

  /** Notifies when the base form changes, for the tuning panel. */
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  // Input

  press(direction: 1 | -1, repeat = false) {
    if (this.running) return;
    this.walkTarget = null;
    if (this.isReduced()) {
      if (!repeat) this.fadeTo(clamp(this.x + direction * REDUCED_STEP, this.minX, this.maxX));
      return;
    }
    if (direction === -1) this.held.left = true;
    else this.held.right = true;
    this.held.last = direction;
    this.facing = direction;
    this.wake();
  }

  release(direction: 1 | -1) {
    if (direction === -1) this.held.left = false;
    else this.held.right = false;
    this.wake();
  }

  releaseAll() {
    this.held.left = false;
    this.held.right = false;
    this.wake();
  }

  /** Walk to a point on the floor, in viewport px. */
  walkTo(clientX: number) {
    if (this.running) return;
    const x = clamp(clientX, this.minX, this.maxX);
    if (this.isReduced()) {
      this.fadeTo(x);
      return;
    }
    this.walkTarget = x;
    this.wake();
  }

  jump() {
    if (this.running || this.isReduced()) return;
    if (!this.grounded || this.anticipating) {
      this.jumpQueuedAt = performance.now();
      return;
    }
    this.endLanding();
    if (this.config.jumpAnticipation > 0) {
      this.anticipating = true;
      this.after(this.config.jumpAnticipation, () => this.takeoff());
    } else {
      this.takeoff();
    }
    this.wake();
  }

  pointerAt(x: number, y: number) {
    this.pointer = { x, y };
    this.wake();
  }

  pointerLeft() {
    this.pointer = null;
    this.wake();
  }

  /**
   * Run: turn into the terminal, print the command, hold, fire the action,
   * then go back to the frame.
   */
  run(command = "run()", action?: () => void) {
    if (this.running) return;
    this.running = true;
    this.runCommand = command;
    this.walkTarget = null;
    this.held.left = false;
    this.held.right = false;
    this.applyForm("terminal");
    this.after(this.config.formChange + this.config.runHold, () => {
      action?.();
      this.running = false;
      this.applyForm(this.baseForm);
    });
    this.wake();
  }

  // Tuning

  setForm(form: Form) {
    this.baseForm = form;
    if (!this.running) this.applyForm(form);
    this.listeners.forEach((listener) => listener());
    this.wake();
  }

  toggleForm() {
    this.setForm(this.baseForm === "frame" ? "terminal" : "frame");
  }

  getForm() {
    return this.baseForm;
  }

  /** Pins an expression, or pass null to let the state choose. */
  setExpression(name: ExpressionName | null) {
    this.expressionOverride = name;
    this.wake();
  }

  setConfig(values: Partial<MascotConfig>) {
    const blinkChanged = values.blinkInterval !== undefined && values.blinkInterval !== this.config.blinkInterval;
    Object.assign(this.config, values);
    this.applyMotionPreference();
    if (blinkChanged) this.scheduleBlink();
    this.wake();
  }

  setTimeScale(scale: number) {
    this.timeScale = scale;
    this.applyMotionPreference();
    this.wake();
  }

  /** Forces reduced motion on or off. Pass null to follow the system. */
  setReducedMotion(value: boolean | null) {
    this.reducedOverride = value;
    this.onReducedChange();
  }

  // Internals

  private isReduced() {
    return this.reducedOverride ?? this.reducedQuery.matches;
  }

  private onReducedChange = () => {
    this.applyMotionPreference();
    if (this.isReduced()) {
      this.grounded = true;
      this.anticipating = false;
      this.y = 0;
      this.vy = 0;
      this.vx = 0;
      this.walkTarget = null;
      this.held.left = false;
      this.held.right = false;
    }
    this.wake();
  };

  private applyMotionPreference() {
    const reduced = this.isReduced();
    this.root.toggleAttribute("data-reduced", reduced);
    const formMs = reduced ? 0 : this.config.formChange / this.timeScale;
    this.root.style.setProperty("--mascot-form-ms", `${formMs}ms`);
    this.root.style.setProperty("--mascot-fade-ms", `${FADE / this.timeScale}ms`);
  }

  private applyForm(form: Form) {
    this.root.dataset.form = form;
  }

  /** setTimeout on the mascot's clock, so slow motion stretches it too. */
  private after(ms: number, fn: () => void) {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
      this.wake();
    }, ms / this.timeScale);
    this.timers.add(id);
    return id;
  }

  private cancel(id: number) {
    window.clearTimeout(id);
    this.timers.delete(id);
  }

  private takeoff() {
    this.anticipating = false;
    this.grounded = false;
    this.vy = jumpPhysics(this.config.jumpApex, this.config.airTime).launch;
  }

  private land() {
    const c = this.config;
    this.y = 0;
    this.vy = 0;
    this.grounded = true;
    // Kick the body toward the squash on impact.
    this.w.velocity += (c.landWidth - this.w.value) * 16;
    this.h.velocity += (c.landHeight - this.h.value) * 16;
    if ((performance.now() - this.jumpQueuedAt) * this.timeScale < JUMP_BUFFER) {
      this.jumpQueuedAt = -Infinity;
      this.jump();
      return;
    }
    this.endLanding();
    this.squashing = true;
    this.landing = true;
    this.landTimers = [
      this.after(c.landHold, () => {
        this.squashing = false;
      }),
      this.after(c.landTime, () => {
        this.landing = false;
      }),
    ];
  }

  private endLanding() {
    this.landTimers.forEach((id) => this.cancel(id));
    this.landTimers = [];
    this.squashing = false;
    this.landing = false;
  }

  private fadeTo(x: number) {
    this.fadeTarget = x;
    if (x !== this.x) this.facing = x > this.x ? 1 : -1;
    if (this.fading) return;
    this.fading = true;
    this.root.style.opacity = "0";
    this.cancel(this.fadeTimer);
    this.fadeTimer = this.after(FADE, () => {
      this.x = this.fadeTarget;
      this.fading = false;
      this.root.style.opacity = "1";
    });
    this.wake();
  }

  private scheduleBlink() {
    window.clearTimeout(this.blinkTimer);
    const delay = this.config.blinkInterval * (0.5 + Math.random());
    this.blinkTimer = window.setTimeout(() => this.blink(Math.random() < 0.2), delay / this.timeScale);
  }

  private blink(twice: boolean) {
    if (document.hidden) {
      this.scheduleBlink();
      return;
    }
    this.blinking = true;
    this.wake();
    this.after(this.config.blinkDuration, () => {
      this.blinking = false;
      if (twice) this.after(this.config.blinkDuration * 1.2, () => this.blink(false));
      else this.scheduleBlink();
    });
  }

  private heldDirection(): -1 | 0 | 1 {
    if (this.held.left && this.held.right) return this.held.last;
    if (this.held.left) return -1;
    if (this.held.right) return 1;
    return 0;
  }

  private isMoving() {
    return this.fading || Math.abs(this.vx) > MOVING || (!this.running && this.heldDirection() !== 0);
  }

  private resolveExpression(): ExpressionName {
    if (this.expressionOverride) return this.expressionOverride;
    if (this.running) return "prompt";
    if (this.landing) return "blink";
    if (!this.grounded || this.anticipating) return "happy";
    if (this.isMoving()) return "look";
    if (this.blinking) return "blink";
    return "open";
  }

  private resolveStatus() {
    if (this.running) return this.runCommand;
    if (this.landing) return "land()";
    if (!this.grounded || this.anticipating) return "jump()";
    if (this.isMoving()) return `move(${this.facing})`;
    return "idle()";
  }

  private updateExpression() {
    const name = this.resolveExpression();
    if (name === this.expression && (name !== "look" || this.facing === this.expressionFacing)) return;
    this.expression = name;
    this.expressionFacing = this.facing;
    this.root.dataset.expression = name;
    const [left, right] = expressionCells(name, this.facing);
    this.assignEye(this.squares.slice(0, 3), left);
    this.assignEye(this.squares.slice(3, 6), right);
  }

  private assignEye(squares: Square[], cells: EyeCells) {
    const ordered = assignCells(
      squares.map((square) => [square.x.value, square.y.value] as const),
      cells,
    );
    squares.forEach((square, i) => {
      square.x.target = ordered[i][0] * CELL_PITCH;
      square.y.target = ordered[i][1] * CELL_PITCH;
    });
  }

  private updateLook() {
    const follow = this.config.eyeFollow;
    let tx = 0;
    let ty = 0;
    if (this.pointer && follow > 0 && !this.running && !this.isMoving()) {
      const cx = this.x;
      const cy = this.floorBottom - this.y - this.h.value * (1 - EYE_HEIGHT);
      const dx = this.pointer.x - cx;
      const dy = this.pointer.y - cy;
      const distance = Math.hypot(dx, dy);
      if (distance > 1) {
        const k = (Math.min(1, distance / 160) * follow) / distance;
        tx = dx * k;
        ty = dy * k * 0.8;
      }
    }
    this.lookX.target = tx;
    this.lookY.target = ty;
  }

  private step(dt: number) {
    const c = this.config;
    const { gravity, launch } = jumpPhysics(c.jumpApex, c.airTime);

    // Horizontal: held keys win over a walk target.
    const direction = this.running ? 0 : this.heldDirection();
    let targetVx = 0;
    if (direction !== 0) {
      targetVx = direction * c.walkSpeed;
      this.facing = direction;
    } else if (this.walkTarget !== null && !this.running) {
      const dx = this.walkTarget - this.x;
      if (Math.abs(dx) < 0.5 && Math.abs(this.vx) < MOVING) {
        this.x = this.walkTarget;
        this.vx = 0;
        this.walkTarget = null;
      } else {
        // Ease into the stop so it arrives without overshooting.
        targetVx = Math.sign(dx) * Math.min(c.walkSpeed, Math.sqrt(1.8 * c.walkAcceleration * Math.abs(dx)));
      }
    }
    const maxChange = c.walkAcceleration * dt;
    this.vx += clamp(targetVx - this.vx, -maxChange, maxChange);
    this.x += this.vx * dt;
    if (this.x < this.minX || this.x > this.maxX) {
      this.x = clamp(this.x, this.minX, this.maxX);
      this.vx = 0;
    }
    if (Math.abs(this.vx) > 1) this.facing = this.vx > 0 ? 1 : -1;

    // Vertical
    if (!this.grounded) {
      this.vy -= gravity * dt;
      this.y += this.vy * dt;
      if (this.y <= 0 && this.vy < 0) this.land();
    }

    // Shape: squash and stretch keep the area roughly constant.
    let tw = BODY;
    let th = BODY;
    if (this.anticipating) {
      tw = lerp(BODY, c.landWidth, 0.3);
      th = lerp(BODY, c.landHeight, 0.3);
    } else if (!this.grounded) {
      const k = clamp(Math.abs(this.vy) / launch, 0, 1);
      tw = lerp(BODY, c.jumpWidth, k);
      th = lerp(BODY, c.jumpHeight, k);
    } else if (this.squashing) {
      tw = c.landWidth;
      th = c.landHeight;
    } else if (Math.abs(this.vx) > MOVING && c.walkBob > 0) {
      this.stepPhase += dt * c.walkStepRate * Math.PI * Math.min(1, Math.abs(this.vx) / c.walkSpeed);
      th = BODY - c.walkBob * Math.abs(Math.sin(this.stepPhase));
      tw = (BODY * BODY) / th;
    } else {
      this.stepPhase = 0;
    }
    this.w.target = tw;
    this.h.target = th;

    stepSpring(this.w, c.stiffness, c.damping, dt);
    stepSpring(this.h, c.stiffness, c.damping, dt);
    for (const square of this.squares) {
      stepSpring(square.x, c.eyeStiffness, c.eyeDamping, dt);
      stepSpring(square.y, c.eyeStiffness, c.eyeDamping, dt);
    }
    stepSpring(this.lookX, c.eyeStiffness / 4, c.eyeDamping / 2, dt);
    stepSpring(this.lookY, c.eyeStiffness / 4, c.eyeDamping / 2, dt);
  }

  private springs() {
    return [this.w, this.h, this.lookX, this.lookY, ...this.squares.flatMap((square) => [square.x, square.y])];
  }

  private isActive() {
    if (
      !this.grounded ||
      this.anticipating ||
      this.walkTarget !== null ||
      this.heldDirection() !== 0 ||
      Math.abs(this.vx) > 0.01
    ) {
      return true;
    }
    let active = false;
    for (const spring of this.springs()) {
      if (!settle(spring)) active = true;
    }
    return active;
  }

  private wake = () => {
    if (!this.started || this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  };

  private tick = (now: number) => {
    const elapsed = Math.min((now - this.last) / 1000, MAX_FRAME);
    this.last = now;
    this.updateExpression();
    this.updateLook();
    let remaining = elapsed * this.timeScale;
    while (remaining > 1e-6) {
      const dt = Math.min(remaining, SUBSTEP);
      this.step(dt);
      remaining -= dt;
    }
    if (this.isReduced()) this.springs().forEach(snap);
    this.updateExpression();
    this.render();
    this.raf = this.isActive() ? requestAnimationFrame(this.tick) : 0;
    if (!this.raf) this.render();
  };

  private render() {
    const written = this.written;

    const transform = `translate3d(${this.x.toFixed(2)}px, ${(-this.y).toFixed(2)}px, 0)`;
    if (transform !== written.transform) {
      this.root.style.transform = transform;
      written.transform = transform;
    }

    const width = `${Math.max(1, this.w.value).toFixed(2)}px`;
    if (width !== written.width) {
      this.box.style.width = width;
      written.width = width;
    }
    const height = `${Math.max(1, this.h.value).toFixed(2)}px`;
    if (height !== written.height) {
      this.box.style.height = height;
      written.height = height;
    }

    const look = `translate(${this.lookX.value.toFixed(2)}px, ${this.lookY.value.toFixed(2)}px)`;
    if (look !== written.look) {
      this.eyesEl.style.transform = look;
      written.look = look;
    }

    for (const square of this.squares) {
      const t = `translate(${square.x.value.toFixed(2)}px, ${square.y.value.toFixed(2)}px)`;
      if (t !== square.written) {
        square.el.style.transform = t;
        square.written = t;
      }
    }

    const status = `> ${this.resolveStatus()}`;
    if (status !== written.status) {
      this.statusEl.textContent = status;
      written.status = status;
    }
  }
}
