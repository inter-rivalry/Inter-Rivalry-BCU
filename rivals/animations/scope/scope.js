import { tweenFov } from './scope-effects.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export class ScopeHUD {
  constructor({ getAmmo = () => 0, getAmmoCapacity = () => 0 } = {}) {
    this.getAmmo = getAmmo;
    this.getAmmoCapacity = getAmmoCapacity;
    this.root = document.getElementById('quick-scope');
    this.camera = null;
    this.normalFov = null;
    this.sequence = 0;
    this.busy = false;
    if (this.root) this.build();
  }

  build() {
    this.root.innerHTML = `
      <div class="scope-shade"></div>
      <div class="scope-system">
        <div class="scope-side-scale" aria-hidden="true">
          <span class="selected">4X <i></i></span><span>3X <i></i></span><span>2X <i></i></span><span>1X <i></i></span>
        </div>
        <div class="scope-bezel">
          <div class="scope-bezel-cut"></div>
          <div class="scope-red-arc scope-arc-a"></div><div class="scope-red-arc scope-arc-b"></div>
          <div class="scope-blue-arc scope-arc-c"></div><div class="scope-blue-arc scope-arc-d"></div>
          <div class="scope-lens">
            <div class="scope-lens-glare"></div><div class="scope-scan"></div>
            <div class="scope-crosshair scope-crosshair-x"><i></i><i></i><b></b></div>
            <div class="scope-crosshair scope-crosshair-y"><i></i><i></i><b></b></div>
            <div class="scope-center"><i></i><b></b></div>
            <div class="scope-range-ticks" aria-hidden="true"></div>
          </div>
          <div class="scope-notch scope-notch-top"></div><div class="scope-notch scope-notch-bottom"></div>
          <div class="scope-notch scope-notch-left"></div><div class="scope-notch scope-notch-right"></div>
        </div>
        <div class="scope-zoom-card"><strong>4X</strong><span>ZOOM</span><i></i></div>
        <div class="scope-ammo-card"><span class="scope-bullet">▮</span><strong data-scope-ammo>12</strong><em>/<span data-scope-capacity>12</span></em><small>AMMO</small></div>
        <div class="scope-weapon-card"><span class="scope-weapon-icon">⌁</span><strong>RIFLE</strong><small>PRIMARY</small></div>
      </div>`;
    const ticks = this.root.querySelector('.scope-range-ticks');
    if (ticks) {
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 24; i++) {
        const tick = document.createElement('i');
        tick.style.setProperty('--tick-angle', `${i * 15}deg`);
        if (i % 3 === 0) tick.classList.add('major');
        frag.appendChild(tick);
      }
      ticks.appendChild(frag);
    }
    this.updateAmmo();
  }

  updateAmmo() {
    if (!this.root) return;
    const ammo = this.root.querySelector('[data-scope-ammo]');
    const capacity = this.root.querySelector('[data-scope-capacity]');
    if (ammo) ammo.textContent = String(this.getAmmo());
    if (capacity) capacity.textContent = String(this.getAmmoCapacity());
  }

  async trigger(camera = this.camera) {
    if (!this.root || !camera) return;
    this.camera = camera;
    if (this.normalFov === null) this.normalFov = camera.userData.normalFov || camera.fov;
    camera.userData.normalFov = this.normalFov;
    const run = ++this.sequence;
    this.root.classList.remove('scope-closing');
    this.root.classList.add('scope-active');
    this.root.setAttribute('aria-hidden', 'false');
    this.root.classList.remove('scope-pulse');
    void this.root.offsetWidth;
    this.root.classList.add('scope-pulse');
    this.updateAmmo();

    await tweenFov(camera, Math.max(18, this.normalFov / 4), 105);
    if (run !== this.sequence) return;
    await wait(165);
    if (run !== this.sequence) return;
    this.root.classList.add('scope-closing');
    await tweenFov(camera, this.normalFov, 135);
    if (run !== this.sequence) return;
    this.root.classList.remove('scope-active', 'scope-closing', 'scope-pulse');
    this.root.setAttribute('aria-hidden', 'true');
  }

  cancel() {
    this.sequence++;
    if (this.camera && this.normalFov !== null) {
      this.camera.fov = this.normalFov;
      this.camera.updateProjectionMatrix();
    }
    if (this.root) {
      this.root.classList.remove('scope-active', 'scope-closing', 'scope-pulse');
      this.root.setAttribute('aria-hidden', 'true');
    }
  }
}
