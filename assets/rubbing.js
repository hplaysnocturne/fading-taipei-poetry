/* The asymmetrical, cut-corner green field from the supplied book cover. */
class PoetryRubbingSurface {
  static shape = [[0, .20], [.28, 0], [1, 0], [1, .55], [.78, .69], [.78, .90], [.60, 1], [.07, .98], [0, .92]];

  constructor(stage, { onReveal, onDismiss, onProgress = () => {} }) {
    this.stage = stage;
    this.canvas = stage.querySelector('.rub-coating');
    this.fxCanvas = stage.querySelector('.rub-fibers');
    this.ctx = this.canvas.getContext('2d');
    this.fx = this.fxCanvas.getContext('2d');
    this.hint = stage.querySelector('.rub-instruction');
    this.progressBar = stage.querySelector('.rub-progress');
    this.progressFill = this.progressBar.querySelector('span');
    this.progressNumber = stage.querySelector('.rub-progress-number');
    this.closeButton = stage.querySelector('.rub-close');
    this.skipButton = stage.querySelector('.rub-skip');
    this.onReveal = onReveal;
    this.onDismiss = onDismiss;
    this.onProgress = onProgress;
    this.phase = 'closed';
    this.pointerId = null;
    this.frame = null;
    this.closeTimer = null;
    this.handoffTimer = null;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
    this.stage.addEventListener('pointerdown', event => this.pointerDown(event));
    this.stage.addEventListener('pointermove', event => this.pointerMove(event));
    this.stage.addEventListener('pointerup', event => this.pointerEnd(event));
    this.stage.addEventListener('pointercancel', event => this.pointerEnd(event));
    this.stage.addEventListener('lostpointercapture', event => this.pointerEnd(event));
    this.stage.addEventListener('click', event => {
      event.stopPropagation();
      if (this.phase === 'revealed' && this.dismissArmed) this.onDismiss(event);
    });
    this.closeButton.addEventListener('click', event => { event.stopPropagation(); this.onDismiss(event); });
    this.skipButton.addEventListener('click', event => { event.stopPropagation(); this.finish(); });
    window.addEventListener('resize', () => { if (this.isOpen && this.phase !== 'closing') this.resize(); });
    this.stage.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const last = this.phase === 'revealed' ? this.closeButton : this.skipButton;
      if (event.shiftKey && document.activeElement === this.closeButton) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); this.closeButton.focus(); }
    });
  }

  get isOpen() { return this.phase !== 'closed'; }

  open(street, index) {
    clearTimeout(this.closeTimer);
    clearTimeout(this.handoffTimer);
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.releasePointer();
    this.phase = 'rubbing';
    this.index = index;
    this.friction = 0;
    this.progress = 0;
    this.strokes = [];
    this.particles = [];
    this.dismissArmed = false;
    this.hint.textContent = '用手指或滑鼠，來回摩擦';
    this.stage.hidden = false;
    this.stage.setAttribute('aria-hidden', 'false');
    this.stage.classList.remove('closing', 'revealed', 'started', 'handing-off');
    this.stage.classList.add('active');
    this.skipButton.disabled = false;
    this.skipButton.tabIndex = 0;
    this.updateProgress();
    this.resize();
    this.closeButton.focus({ preventScroll: true });
  }

  close() {
    if (this.phase === 'closed' || this.phase === 'closing') return;
    clearTimeout(this.handoffTimer);
    this.phase = 'closing';
    this.releasePointer();
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.stage.classList.remove('active');
    this.stage.classList.add('closing');
    this.closeTimer = setTimeout(() => {
      this.stage.hidden = true;
      this.stage.classList.remove('closing', 'revealed', 'started', 'handing-off');
      this.stage.setAttribute('aria-hidden', 'true');
      this.phase = 'closed';
      document.getElementById('rubbingModeButton')?.focus({ preventScroll: true });
    }, 780);
  }

  handoffToPoem() {
    if (this.phase !== 'revealed') return;
    this.phase = 'handoff';
    this.handoffFadeFinished = false;
    this.stage.classList.remove('active');
    this.stage.classList.add('closing', 'handing-off');
    this.handoffTimer = setTimeout(() => {
      this.handoffFadeFinished = true;
      this.completeHandoffWhenReleased();
    }, 780);
  }

  completeHandoffWhenReleased() {
    if (this.phase !== 'handoff' || !this.handoffFadeFinished || this.pointerId !== null) return;
    // Keep swallowing the final pointer-up and its compatibility click.
    clearTimeout(this.handoffTimer);
    this.handoffTimer = setTimeout(() => {
      if (this.phase !== 'handoff' || this.pointerId !== null) return;
      this.stage.hidden = true;
      this.stage.classList.remove('closing', 'revealed', 'started', 'handing-off');
      this.stage.setAttribute('aria-hidden', 'true');
      this.phase = 'closed';
      if (this.frame) cancelAnimationFrame(this.frame);
      this.frame = null;
    }, 80);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const canvas of [this.canvas, this.fxCanvas]) {
      canvas.width = Math.round(this.width * dpr);
      canvas.height = Math.round(this.height * dpr);
      canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    this.drawCoating();
    for (const stroke of this.strokes) this.erase(stroke);
    this.particles = [];
    this.lastPoint = null;
  }

  shapePath(ctx) {
    ctx.beginPath();
    PoetryRubbingSurface.shape.forEach(([x, y], i) => {
      if (!i) ctx.moveTo(x * this.width, y * this.height);
      else ctx.lineTo(x * this.width, y * this.height);
    });
    ctx.closePath();
  }

  drawCoating() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.save();
    this.shapePath(ctx);
    const wash = ctx.createLinearGradient(0, 0, this.width, this.height);
    wash.addColorStop(0, '#91bea2');
    wash.addColorStop(.45, '#78ab8e');
    wash.addColorStop(1, '#679f85');
    ctx.fillStyle = wash;
    ctx.fill();
    ctx.clip();
    let seed = 731;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 1700; i++) {
      const x = random() * this.width;
      const y = random() * this.height;
      ctx.strokeStyle = `rgba(233, 239, 212, ${.025 + random() * .07})`;
      ctx.lineWidth = .3 + random() * .6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (random() - .5) * 2, y + 1 + random() * 5);
      ctx.stroke();
    }
    ctx.restore();
    this.shapePath(ctx);
    ctx.strokeStyle = 'rgba(195, 183, 149, .5)';
    ctx.lineWidth = .8;
    ctx.stroke();
  }

  contains(x, y) {
    const points = PoetryRubbingSurface.shape;
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i], [xj, yj] = points[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  point(event) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / this.width, y: (event.clientY - rect.top) / this.height };
  }

  pointerDown(event) {
    event.stopPropagation();
    if (event.target.closest('button') || event.isPrimary === false || (event.button !== undefined && event.button !== 0)) return;
    if (this.phase === 'revealed') {
      // Only a fresh gesture can dismiss; releasing the finishing stroke cannot.
      this.dismissArmed = this.pointerId === null;
      return;
    }
    if (this.phase !== 'rubbing' || this.pointerId !== null) return;
    event.preventDefault();
    this.pointerId = event.pointerId;
    this.lastPoint = this.point(event);
    this.canvas.setPointerCapture(event.pointerId);
  }

  pointerMove(event) {
    if (this.phase !== 'rubbing' || event.pointerId !== this.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const samples = event.getCoalescedEvents?.();
    for (const sample of samples?.length ? samples : [event]) {
      if (this.phase !== 'rubbing') break;
      const next = this.point(sample);
      if (this.lastPoint) this.rub(this.lastPoint, next);
      this.lastPoint = next;
    }
  }

  pointerEnd(event) {
    event.stopPropagation();
    if (event.pointerId !== this.pointerId) return;
    this.releasePointer();
    this.completeHandoffWhenReleased();
  }

  releasePointer() {
    const pointer = this.pointerId;
    this.pointerId = null;
    this.lastPoint = null;
    if (pointer !== null && this.canvas.hasPointerCapture?.(pointer)) this.canvas.releasePointerCapture(pointer);
  }

  rub(from, to) {
    const dx = (to.x - from.x) * this.width;
    const dy = (to.y - from.y) * this.height;
    const distance = Math.hypot(dx, dy);
    if (distance < 1) return;
    const steps = Math.max(1, Math.ceil(distance / (this.width * .025)));
    let insideSteps = 0;
    for (let i = 1; i <= steps; i++) {
      const t = (i - .5) / steps;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      if (this.contains(x, y)) {
        insideSteps++;
        this.emitFibers(x * this.width, y * this.height, dx, dy);
      }
    }
    if (!insideSteps) return;
    this.stage.classList.add('started');
    this.hint.textContent = '慢慢擦，讓記憶變淡';
    this.friction += (distance / this.width) * (insideSteps / steps);
    this.progress = Math.min(1, this.friction / 8.5);
    const stroke = { from, to, seed: this.strokes.length + 19 };
    this.strokes.push(stroke);
    this.erase(stroke);
    this.updateProgress();
    this.queueFrame();
    if (this.progress >= 1) this.finish();
  }

  erase({ from, to, seed }) {
    const ctx = this.ctx;
    const x1 = from.x * this.width, y1 = from.y * this.height;
    const x2 = to.x * this.width, y2 = to.y * this.height;
    const radius = this.width * .065;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = radius * 2;
    ctx.strokeStyle = 'rgba(0, 0, 0, .28)';
    ctx.shadowColor = 'rgba(0, 0, 0, .4)';
    ctx.shadowBlur = radius * .3;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.shadowBlur = 0;
    // Fine uneven cuts at the brush boundary make the worn edge fibrous.
    const len = Math.max(1, Math.hypot(x2 - x1, y2 - y1));
    const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
    for (let i = 0; i < 12; i++) {
      const t = ((i * 37 + seed * 13) % 101) / 100;
      const side = i % 2 ? 1 : -1;
      const offset = side * radius * (.7 + ((seed + i * 7) % 17) / 23);
      const x = x1 + (x2 - x1) * t + nx * offset;
      const y = y1 + (y2 - y1) * t + ny * offset;
      ctx.lineWidth = .45 + (i % 3) * .45;
      ctx.strokeStyle = 'rgba(0, 0, 0, .65)';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + nx * side * 4 + 2, y + ny * side * 4 - 6); ctx.stroke();
    }
    ctx.restore();
  }

  emitFibers(x, y, dx, dy) {
    const speed = Math.max(1, Math.hypot(dx, dy));
    for (let i = 0; i < 3; i++) {
      const angle = Math.random() * Math.PI * 2;
      const offset = this.width * (.025 + Math.random() * .045);
      this.particles.push({
        x: x + Math.cos(angle) * offset, y: y + Math.sin(angle) * offset,
        vx: this.reducedMotion ? 0 : dx / speed * 12 + (Math.random() - .5) * 20,
        vy: this.reducedMotion ? 0 : dy / speed * 10 + 6 + Math.random() * 14,
        length: 3 + Math.random() * 11, angle: angle * .35 - .7,
        life: this.reducedMotion ? .3 : .6 + Math.random() * .7, maxLife: 1.3,
        width: .4 + Math.random() * .65
      });
    }
    if (this.particles.length > 500) this.particles.splice(0, this.particles.length - 500);
  }

  queueFrame() {
    if (this.frame || !this.isOpen || this.phase === 'closing') return;
    this.lastFrameTime = performance.now();
    this.frame = requestAnimationFrame(now => this.drawFibers(now));
  }

  drawFibers(now) {
    this.frame = null;
    const dt = Math.min(.05, Math.max(.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.fx.clearRect(0, 0, this.width, this.height);
    this.particles = this.particles.filter(p => p.life > 0);
    for (const p of this.particles) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      this.fx.save();
      this.fx.translate(p.x, p.y); this.fx.rotate(p.angle);
      this.fx.strokeStyle = `rgba(239, 239, 217, ${Math.max(0, p.life / p.maxLife) * .85})`;
      this.fx.lineWidth = p.width;
      this.fx.beginPath(); this.fx.moveTo(0, 0);
      this.fx.lineTo(p.length * .35, -1.2); this.fx.lineTo(p.length * .65, .5); this.fx.lineTo(p.length, -1.8);
      this.fx.stroke(); this.fx.restore();
    }
    if (this.particles.length && this.isOpen && this.phase !== 'closing') this.frame = requestAnimationFrame(time => this.drawFibers(time));
  }

  updateProgress() {
    const percent = Math.round(this.progress * 100);
    this.canvas.style.opacity = String(Math.pow(1 - this.progress, .8));
    this.onProgress(this.progress);
    this.progressFill.style.transform = `scaleX(${this.progress})`;
    this.progressBar.setAttribute('aria-valuenow', String(percent));
    this.progressNumber.textContent = `${percent}%`;
  }

  finish() {
    if (this.phase !== 'rubbing') return;
    this.phase = 'revealed';
    this.progress = 1;
    this.dismissArmed = false;
    this.updateProgress();
    this.stage.classList.add('revealed', 'started');
    this.hint.textContent = '';
    this.skipButton.disabled = true;
    this.skipButton.tabIndex = -1;
    this.closeButton.focus({ preventScroll: true });
    this.onReveal(this.index);
  }
}
