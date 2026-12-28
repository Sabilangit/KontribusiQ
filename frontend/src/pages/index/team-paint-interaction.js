import irisPath from "./team-paint-iris.json";

const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));

export function setPaintingPose(art, hoverX, hoverY, x, y, spin) {
  const dx = clamp(-hoverX * 2.4 + x * .042 + spin * .003, 3);
  const dy = clamp(-hoverY * 2 + y * .075, 2.5);
  art.style.setProperty("--art-x", `${dx.toFixed(2)}%`);
  art.style.setProperty("--art-y", `${dy.toFixed(2)}%`);
  art.style.setProperty("--foil-x", `${(50 + clamp(hoverX * 39 - x * 1.05, 48)).toFixed(1)}%`);
  art.style.setProperty("--foil-y", `${(50 + clamp(hoverY * 32 - y * 1.17, 48)).toFixed(1)}%`);
  art.style.setProperty("--foil-light", (Math.min(.64, .12 + Math.hypot(hoverX, hoverY) * .19 + Math.abs(spin) * .003)).toFixed(2));
}

function animate(element, keyframes, duration) {
  element.getAnimations().forEach((animation) => animation.cancel());
  element.animate(keyframes, { duration, easing: "ease-out" });
}

export function movePainting(art, x, y, momentum = 0) {
  const effect = art.querySelector(".team-paint-response");
  if (!effect) return;
  switch (art.dataset.painting) {
    case "sabil":
      effect.style.left = `${x * 100}%`;
      effect.style.top = `${y * 100}%`;
      animate(effect, [
        { opacity: .58, transform: "translate(-50%, -50%) scale(.2) rotate(-9deg)" },
        { opacity: .25, offset: .52 },
        { opacity: 0, transform: "translate(-50%, -50%) scale(1.38) rotate(-4deg)" },
      ], 890);
      break;
    case "ridho": {
      const video = art.querySelector("video");
      if (!video || video.paused || Math.abs(x - .515) > .36 || Math.abs(y - .205) > .29) return;
      const index = Math.floor(video.currentTime * 7.5) % irisPath.length;
      const [eyeX, eyeY] = irisPath[index];
      const offsetX = clamp((x * 100 - eyeX) * .07, .8);
      const offsetY = clamp((y * 100 - eyeY) * .07, .42);
      effect.style.left = `calc(${(eyeX - 50) * 1.08 + 50 + offsetX}% + var(--art-x, 0%))`;
      effect.style.top = `calc(${(eyeY - 50) * 1.08 + 50 + offsetY}% + var(--art-y, 0%))`;
      animate(effect, [{ opacity: .42 }, { opacity: .72, offset: .3 }, { opacity: 0 }], 420);
      break;
    }
    default:
      if (!momentum) return;
      [...effect.children].forEach((petal, index) => {
        const offset = clamp(momentum, 1) * (24 + index * 8);
        const fall = 21 + index * 15;
        animate(petal, [
          { opacity: 0, transform: "translate3d(0,0,0) rotate(-22deg)" },
          { opacity: .94, offset: .18 },
          { opacity: .86, offset: .66 },
          { opacity: 0, transform: `translate3d(${offset}cqw,${fall}cqw,0) rotate(${offset * 3.6}deg)` },
        ], 960 + index * 150);
      });
  }
}
