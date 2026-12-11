// Musik latar halaman depan. Tanpa file lagu, musik disintesis dengan Web Audio.
// Bila LAGU diisi, lagu dari file yang diputar; sintesis dipakai sebagai cadangan jika lagu gagal.
const LAGU = "audio/windburn.mp3";
const VOL_MAIN = 1.5;
const E = 60 / 84 / 2;
const CH = [
  [50, 57, 61, 66],
  [47, 54, 57, 62],
  [43, 50, 54, 59],
  [45, 52, 57, 59],
];
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
const isVidLocked = () => document.documentElement.classList.contains("vid-lock");

// Membuat pemutar musik. onChange dipanggil setiap status putar berubah.
// dispose() melepas listener dan menutup AudioContext saat komponen dilepas.
export function createMusic({ onChange } = {}) {
  let c = null;
  let m = null;
  let f = null;
  let sg = null;
  let nz = null;
  let iv = null;
  let on = false;
  let st = 0;
  let nx = 0;
  let au = null;
  let failed = false;
  let cb = onChange ?? null;
  let lvl = VOL_MAIN;
  let muted = false;
  let pendingRemove = null;
  try {
    muted = localStorage.getItem("kq-muted") === "1";
  } catch (e) {}

  const emit = () => {
    if (cb) cb();
  };
  const useSong = () => !!LAGU && !failed;

  function osc(ty, fr, t, a, h, d, pk, dest, det) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = ty;
    o.frequency.value = fr;
    if (det) o.detune.value = det;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(pk, t + a);
    g.gain.setValueAtTime(pk, t + a + h);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + h + d);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + a + h + d + 0.1);
  }

  function play(s, t) {
    const ch = CH[Math.floor(s / 24) % 4];
    if (s % 24 === 0) {
      ch.forEach((n, i) => {
        osc("triangle", hz(n), t, 2, 3, 4, 0.07, f, i * 3);
        osc("sawtooth", hz(n), t, 2.4, 3, 4, 0.018, f, -6 + i * 4);
      });
      osc("sine", hz(ch[0] - 12), t, 0.08, 5, 3, 0.2, m, 0);
    }
    const pool = ch.map((n) => n + 12).concat(ch.map((n) => n + 24));
    if (Math.random() > 0.22) osc("triangle", hz(pool[(s * 3 + (s >> 3)) % pool.length]), t, 0.01, 0, 0.9, 0.14, f, 0);
    if (s % 2 === 0) {
      const b = c.createBufferSource();
      const g = c.createGain();
      const h = c.createBiquadFilter();
      b.buffer = nz;
      h.type = "highpass";
      h.frequency.value = 6500;
      g.gain.setValueAtTime(0.03, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      b.connect(h);
      h.connect(g);
      g.connect(m);
      b.start(t, Math.random() * 0.8, 0.06);
    }
  }

  function init() {
    c = new (window.AudioContext || window.webkitAudioContext)();
    m = c.createGain();
    m.gain.value = 0;
    f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 900;
    f.Q.value = 0.6;
    const dl = c.createDelay(1);
    dl.delayTime.value = E * 3;
    const fb = c.createGain();
    const wet = c.createGain();
    fb.gain.value = 0.38;
    wet.gain.value = 0.4;
    f.connect(m);
    f.connect(dl);
    dl.connect(fb);
    fb.connect(dl);
    dl.connect(wet);
    wet.connect(m);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -8;
    comp.knee.value = 6;
    comp.ratio.value = 12;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    m.connect(comp);
    comp.connect(c.destination);
    sg = c.createGain();
    sg.gain.value = 0;
    sg.connect(comp);
    nz = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = nz.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  function tg() {
    if (!c) return;
    const t = c.currentTime;
    if (au && useSong()) {
      sg.gain.cancelScheduledValues(t);
      sg.gain.setTargetAtTime(on ? lvl : 0, t, 0.7);
    } else {
      m.gain.cancelScheduledValues(t);
      m.gain.setTargetAtTime(on ? 0.9 * lvl : 0, t, 0.7);
    }
  }

  function sStart() {
    try {
      if (!c) init();
      c.resume();
      if (!iv) {
        nx = c.currentTime + 0.1;
        st = 0;
        iv = setInterval(() => {
          while (nx < c.currentTime + 0.4) {
            play(st, nx);
            nx += E;
            st++;
          }
        }, 100);
      }
      on = true;
      tg();
    } catch (e) {
      on = false;
    }
    emit();
  }

  function sStop() {
    if (!c) return;
    on = false;
    tg();
    emit();
    setTimeout(() => {
      if (!on && iv) {
        clearInterval(iv);
        iv = null;
      }
    }, 1400);
  }

  function unlock() {
    try {
      if (!c) init();
      if (c.state !== "running") c.resume();
    } catch (e) {}
  }

  function fallback() {
    failed = true;
    if (au) {
      try {
        au.pause();
      } catch (e) {}
      au = null;
    }
    if (sg && c) sg.gain.value = 0;
    on = false;
    sStart();
  }

  function watch() {
    setTimeout(() => {
      if (!on) return;
      if (useSong() && au) {
        if (c.state !== "running" || au.paused || au.currentTime < 0.05) fallback();
      } else if (c && c.state !== "running") {
        c.resume()
          .then(() => {
            if (c.state !== "running") {
              on = false;
              emit();
            }
          })
          .catch(() => {
            on = false;
            emit();
          });
      }
    }, 1800);
  }

  const onVisibility = () => {
    if (c) {
      if (document.hidden) c.suspend();
      else if (on) c.resume();
    }
    if (au) {
      if (document.hidden) au.pause();
      else if (on) au.play().catch(() => {});
    }
  };
  document.addEventListener("visibilitychange", onVisibility);

  const api = {
    start() {
      unlock();
      if (!useSong()) {
        sStart();
        watch();
        return;
      }
      if (!au) {
        au = new Audio(LAGU);
        au.loop = true;
        au.preload = "none";
        au.addEventListener("error", () => {
          if (au) fallback();
        });
        try {
          const src = c.createMediaElementSource(au);
          src.connect(sg);
        } catch (e) {}
      }
      on = true;
      emit();
      au.play()
        .then(() => {
          if (au) tg();
        })
        .catch(() => {
          if (au) fallback();
        });
      tg();
      watch();
    },
    stop() {
      if (useSong() && au) {
        const a = au;
        on = false;
        tg();
        emit();
        setTimeout(() => {
          if (!on) a.pause();
        }, 900);
        return;
      }
      sStop();
    },
    stopNow() {
      on = false;
      if (c) {
        const t = c.currentTime;
        if (sg) {
          sg.gain.cancelScheduledValues(t);
          sg.gain.setValueAtTime(0, t);
        }
        if (m) {
          m.gain.cancelScheduledValues(t);
          m.gain.setValueAtTime(0, t);
        }
      }
      if (au) {
        try {
          au.pause();
        } catch (e) {}
      }
      if (iv) {
        clearInterval(iv);
        iv = null;
      }
      emit();
    },
    setLevel(v) {
      lvl = v;
      tg();
    },
    auto() {
      if (muted || on || isVidLocked()) return;
      try {
        if (!c) init();
        c.resume();
      } catch (e) {}
      const go = () => {
        if (!muted && !on && !isVidLocked()) api.start();
      };
      setTimeout(() => {
        if (c && c.state === "running") {
          go();
          return;
        }
        const ev = ["pointerdown", "keydown", "touchstart"];
        const h = (e) => {
          if (isVidLocked() || e?.target?.closest?.("#playVidBtn,#playVidMob,#vidModal")) return;
          ev.forEach((x) => removeEventListener(x, h, true));
          pendingRemove = null;
          go();
        };
        ev.forEach((x) => addEventListener(x, h, true));
        pendingRemove = () => ev.forEach((x) => removeEventListener(x, h, true));
        emit();
      }, 250);
    },
    setMuted(b) {
      muted = b;
      try {
        localStorage.setItem("kq-muted", b ? "1" : "0");
      } catch (e) {}
    },
    bright(p) {
      if (!useSong() && c) f.frequency.setTargetAtTime(700 + p * 2300, c.currentTime, 0.5);
    },
    onchange(fn) {
      cb = fn;
    },
    dispose() {
      document.removeEventListener("visibilitychange", onVisibility);
      pendingRemove?.();
      pendingRemove = null;
      clearInterval(iv);
      iv = null;
      on = false;
      cb = null;
      try {
        au?.pause();
      } catch (e) {}
      try {
        c?.close();
      } catch (e) {}
    },
    get on() {
      return on;
    },
    get muted() {
      return muted;
    },
  };
  return api;
}
