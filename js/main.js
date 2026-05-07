// Battery ring animation
(function () {
  const circumference = 2 * Math.PI * 120; // 753.98
  const progress = document.getElementById('ringProgress');
  const glow = document.getElementById('ringGlow');
  const pctLabel = document.getElementById('batteryPct');
  const batteryIcon = document.getElementById('batteryIcon');

  const target = 78;

  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  function setRing(pct) {
    const offset = circumference * (1 - pct / 100);
    progress.style.strokeDashoffset = offset;
    glow.style.strokeDashoffset = offset;
    pctLabel.textContent = Math.round(pct) + '%';

    const grad = document.getElementById('ringGradient');
    let startColor, endColor;
    if (pct <= 15) { startColor = '#FF8E98'; endColor = '#FF5E78'; }
    else if (pct <= 35) { startColor = '#FFB07A'; endColor = '#FF8B3D'; }
    else if (pct <= 60) { startColor = '#FFE06A'; endColor = '#FFD54A'; }
    else if (pct <= 80) { startColor = '#8AEFAA'; endColor = '#52E082'; }
    else { startColor = '#7FFFFF'; endColor = '#12D96B'; }

    grad.children[0].setAttribute('stop-color', startColor);
    grad.children[1].setAttribute('stop-color', endColor);
    pctLabel.style.color = endColor;
    pctLabel.style.textShadow = `0 0 30px ${endColor}99`;
    if (batteryIcon) {
      batteryIcon.style.color = endColor;
      batteryIcon.style.filter = `drop-shadow(0 0 18px ${endColor}55)`;
      batteryIcon.style.transform = pct >= 80 ? 'translateY(-1px) scale(1.04)' : 'translateY(0) scale(1)';
    }
  }

  const duration = 1800;
  const start = performance.now();

  function tick(now) {
    const elapsed = now - start;
    const t = Math.min(elapsed / duration, 1);
    const val = easeOutCubic(t) * target;
    setRing(val);
    if (t < 1) requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);

  setTimeout(function loop() {
    const vals = [78, 55, 30, 12, 95];
    let idx = 0;
    setInterval(function () {
      const v = vals[idx % vals.length];
      const s = performance.now();
      const from = parseFloat(pctLabel.textContent) || 0;

      function animTo(now) {
        const t = Math.min((now - s) / 1400, 1);
        setRing(from + (v - from) * easeOutCubic(t));
        if (t < 1) requestAnimationFrame(animTo);
      }
      requestAnimationFrame(animTo);
      idx++;
    }, 3000);
  }, 2200);
})();

// Smooth scroll for anchor links
document.querySelectorAll('a[href^="#"]').forEach(function (a) {
  a.addEventListener('click', function (e) {
    const id = this.getAttribute('href').slice(1);
    if (!id) return;
    const el = document.getElementById(id);
    if (el) {
      e.preventDefault();
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
});

// Palette hover notes
(function () {
  const toggle = document.getElementById('soundToggle');
  const bars = Array.from(document.querySelectorAll('.palette-bar[data-note]'));
  if (!toggle || !bars.length) return;

  const noteMap = {
    C4: 261.63,
    D4: 293.66,
    E4: 329.63,
    G4: 392.0,
    A4: 440.0,
  };

  let audioEnabled = true;
  let audioContext = null;
  let unlocked = false;
  let lastPlayAt = 0;
  const hoverCooldown = 140;

  function updateToggleUi() {
    toggle.setAttribute('aria-pressed', String(audioEnabled));
    toggle.setAttribute('aria-label', audioEnabled ? 'Som das barras ligado' : 'Som das barras desligado');
  }

  function ensureAudioContext() {
    if (!audioContext) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      audioContext = new AudioContextClass();
    }
    return audioContext;
  }

  async function unlockAudio() {
    const ctx = ensureAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch (_) {
        return false;
      }
    }
    unlocked = ctx.state === 'running';
    return unlocked;
  }

  function playChime(noteName) {
    const now = performance.now();
    if (!audioEnabled || now - lastPlayAt < hoverCooldown) return;
    lastPlayAt = now;

    const ctx = ensureAudioContext();
    if (!ctx || ctx.state !== 'running') return;

    const frequency = noteMap[noteName];
    if (!frequency) return;

    const startTime = ctx.currentTime;
    const partials = [
      { ratio: 1.0, gain: 0.034, type: 'sine', decay: 1.2 },
      { ratio: 2.76, gain: 0.022, type: 'sine', decay: 0.95 },
      { ratio: 4.07, gain: 0.013, type: 'triangle', decay: 0.75 },
    ];

    const mix = ctx.createGain();
    mix.gain.setValueAtTime(0.9, startTime);

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.setValueAtTime(420, startTime);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(4800, startTime);
    lowpass.Q.setValueAtTime(1.1, startTime);

    mix.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(ctx.destination);

    partials.forEach(function (partial) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = partial.type;
      osc.frequency.setValueAtTime(frequency * partial.ratio, startTime);
      gainNode.gain.setValueAtTime(0.0001, startTime);
      gainNode.gain.exponentialRampToValueAtTime(partial.gain, startTime + 0.01);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + partial.decay);
      osc.connect(gainNode);
      gainNode.connect(mix);
      osc.start(startTime);
      osc.stop(startTime + partial.decay + 0.05);
    });
  }

  updateToggleUi();

  toggle.addEventListener('click', async function () {
    audioEnabled = !audioEnabled;
    updateToggleUi();
    if (audioEnabled && !unlocked) {
      await unlockAudio();
    }
  });

  ['pointerdown', 'keydown', 'touchstart'].forEach(function (eventName) {
    window.addEventListener(eventName, function bootstrap() {
      unlockAudio();
      window.removeEventListener(eventName, bootstrap, { capture: true });
    }, { passive: true, capture: true, once: true });
  });

  bars.forEach(function (bar) {
    bar.addEventListener('mouseenter', function () {
      if (!audioEnabled) return;
      playChime(bar.dataset.note);
    });
  });
})();



