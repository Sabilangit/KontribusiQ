const { test } = require('node:test');
const assert = require('node:assert/strict');
const motion = import('../frontend/src/pages/index/landing-motion.js');

test('landing motion converges at the same rate across refresh rates and stops', async () => {
  const { approach } = await motion;
  const sample = hz => {
    let y = 0;
    for (let i = 0; i < hz / 5; i++) y = approach(y, 900, 1000 / hz);
    return y;
  };
  for (const hz of [30, 60, 90]) assert.ok(Math.abs(sample(hz) - sample(120)) < 1e-8);
  assert.equal(approach(100.05, 100, 16), 100);
  assert.ok(approach(100, 0, 16) < 100);
});

test('cube and roles have continuous, monotonic progress and stable endpoints', async () => {
  const { sceneProgress } = await motion;
  for (const last of [2, 3]) {
    let previous = 0;
    for (let i = -10; i <= last * 1000 + 10; i++) {
      const value = sceneProgress(i / 1000, last);
      assert.ok(value >= previous && value - previous < .002);
      if (i % 1000 === 0) assert.equal(value, i / 1000);
      previous = value;
    }
    assert.equal(previous, last);
  }
});

test('small scroll reversals do not switch steps repeatedly', async () => {
  const { activeScene } = await motion;
  let scene = 0;
  const steps = [.49, .51, .58, .48, .41, 3].map(p => scene = activeScene(p, scene));
  assert.deepEqual(steps, [0, 0, 1, 1, 0, 3]);
});
