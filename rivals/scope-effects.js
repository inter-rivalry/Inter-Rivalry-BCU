// Small, allocation-light animation helpers for the RIVALS 4x scope.
const activeTweens = new WeakMap();
export const easeOutCubic = t => 1 - Math.pow(1 - t, 3);

export function tweenFov(camera, targetFov, duration, easing = easeOutCubic) {
  if (!camera) return Promise.resolve();
  const previous = activeTweens.get(camera);
  if (previous) {
    cancelAnimationFrame(previous.raf);
    previous.resolve();
  }
  const startFov = camera.fov;
  const startTime = performance.now();
  return new Promise(resolve => {
    const tween = { raf: 0, resolve };
    const finish = () => {
      if (activeTweens.get(camera) === tween) activeTweens.delete(camera);
      resolve();
    };
    const step = now => {
      const t = Math.min(1, (now - startTime) / Math.max(1, duration));
      camera.fov = startFov + (targetFov - startFov) * easing(t);
      camera.updateProjectionMatrix();
      if (t < 1) tween.raf = requestAnimationFrame(step);
      else finish();
    };
    activeTweens.set(camera, tween);
    tween.raf = requestAnimationFrame(step);
  });
}
