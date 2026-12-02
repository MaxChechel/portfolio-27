/**
 * Every motion value for the mascot. The tuning panel (development and
 * preview only) edits a live copy of this object and can copy the tuned
 * values back out, to paste here.
 *
 * Times are in milliseconds, distances in px, speeds in px per second.
 * Springs use unit mass: stiffness and damping as in most spring libraries.
 */
export const config = {
  // Walk
  walkSpeed: 320,
  walkAcceleration: 2800,
  walkBob: 3,
  walkStepRate: 7,

  // Jump
  jumpApex: 180,
  airTime: 520,
  jumpAnticipation: 60,
  jumpWidth: 46,
  jumpHeight: 70,

  // Land
  landWidth: 90,
  landHeight: 40,
  landHold: 50,
  landTime: 260,

  // Body squash and stretch spring
  stiffness: 400,
  damping: 22,

  // Eye squares moving between cells
  eyeStiffness: 1200,
  eyeDamping: 50,
  eyeFollow: 3,

  // Blink
  blinkInterval: 3800,
  blinkDuration: 130,

  // Form change and run
  formChange: 200,
  runHold: 300,
};

export type MascotConfig = typeof config;
export type MascotConfigKey = keyof MascotConfig;
