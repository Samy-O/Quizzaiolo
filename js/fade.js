// Volume fades are cancelled and restored whenever playback is paused, stopped, or changed.
const states = new WeakMap();

export const isFading = (element) => states.has(element);

export function cancelFade(element) {
  const state = states.get(element);
  if (!state) return;
  if (state.timer !== null) clearInterval(state.timer);
  element.volume = state.volume;
  states.delete(element);
}

/** Fades to silence over `duration` seconds. The final state stays registered until cancelFade. */
export function fadeOut(element, duration) {
  cancelFade(element);
  if (!Number.isFinite(duration) || duration <= 0) return;
  const initialVolume = element.volume;
  const started = Date.now();
  const state = { volume: initialVolume, timer: null };
  state.timer = setInterval(() => {
    const progress = Math.min(1, (Date.now() - started) / (duration * 1000));
    element.volume = Math.max(0, initialVolume * (1 - progress));
    if (progress >= 1) {
      clearInterval(state.timer);
      state.timer = null;
    }
  }, 50);
  states.set(element, state);
}

/** Fades from silence up to the element's volume over `duration` seconds. */
export function fadeIn(element, duration) {
  cancelFade(element);
  if (!Number.isFinite(duration) || duration <= 0) return;
  const targetVolume = element.volume;
  const started = Date.now();
  element.volume = 0;
  const state = { volume: targetVolume, timer: null };
  state.timer = setInterval(() => {
    const progress = Math.min(1, (Date.now() - started) / (duration * 1000));
    element.volume = targetVolume * progress;
    if (progress >= 1) {
      clearInterval(state.timer);
      state.timer = null;
      element.volume = targetVolume;
    }
  }, 50);
  states.set(element, state);
}
