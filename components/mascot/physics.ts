export type Spring = {
  value: number;
  velocity: number;
  target: number;
};

export function createSpring(value: number): Spring {
  return { value, velocity: 0, target: value };
}

/** One semi-implicit Euler step for a unit-mass spring. Keep dt small (≤ 1/120 s). */
export function stepSpring(spring: Spring, stiffness: number, damping: number, dt: number) {
  const force = -stiffness * (spring.value - spring.target) - damping * spring.velocity;
  spring.velocity += force * dt;
  spring.value += spring.velocity * dt;
}

/** True when the spring is at rest. Snaps it onto the target when it is. */
export function settle(spring: Spring, epsilon = 0.01): boolean {
  if (Math.abs(spring.value - spring.target) < epsilon && Math.abs(spring.velocity) < epsilon) {
    spring.value = spring.target;
    spring.velocity = 0;
    return true;
  }
  return false;
}

export function snap(spring: Spring) {
  spring.value = spring.target;
  spring.velocity = 0;
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

/** Jump physics from apex height and total air time. */
export function jumpPhysics(apex: number, airTimeMs: number) {
  const t = airTimeMs / 1000;
  return { gravity: (8 * apex) / (t * t), launch: (4 * apex) / t };
}
