export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const mix = (from, to, amount) => from + (to - from) * amount;
export const approach = (value, target, step) => (value < target ? Math.min(target, value + step) : Math.max(target, value - step));
// Moves toward a target at the same pace whatever the frame rate is.
export const ease = (value, target, rate, dt) => target + (value - target) * Math.exp(-rate * dt);
export const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
export const radians = (degrees) => (degrees * Math.PI) / 180;
