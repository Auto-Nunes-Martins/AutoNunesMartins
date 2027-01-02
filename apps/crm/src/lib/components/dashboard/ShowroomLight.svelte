<script lang="ts">
  // A perspective ribbon, projected in the small area between the copy and the photo.
  // Never sample the photo or modify the crop selected on the public site.
  let { active, slide }: { active: boolean; slide: string } = $props();
  let canvas: HTMLCanvasElement;
  let time = 0,
    rotation = 0;

  $effect(() => {
    const ctx = canvas.getContext('2d');
    if (!ctx || !active) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const panel = canvas.parentElement!;
    const tokens = getComputedStyle(panel);
    const accent = tokens.getPropertyValue('--brand').trim();
    const bright = tokens.getPropertyValue('--brand-bright').trim();
    let frame = 0,
      last = 0,
      width = 0,
      height = 0;
    let shift = 0,
      target = 0,
      lift = 0,
      vertical = 0;
    const seed = (slide.split('').reduce((n, c) => n + c.charCodeAt(0), 0) % 8) * 0.2;
    let stroke: CanvasGradient;

    const steps = 80,
      rails = 32;
    const cos = new Float32Array(steps + 1),
      sin = new Float32Array(steps + 1),
      axis = new Float32Array(steps + 1);
    function draw(now: number) {
      if (!reduce.matches) frame = requestAnimationFrame(draw);
      if (!width || !height || (last && now - last < 1000 / 32)) return;
      const dt = last ? Math.min((now - last) / 1000, 0.12) : 0;
      time += dt;
      last = now;
      shift += (target - shift) * (1 - Math.exp(-dt * 5));
      lift += (vertical - lift) * (1 - Math.exp(-dt * 5));
      rotation += (seed - rotation) * (1 - Math.exp(-dt * 2.7));
      const phase = time * 0.52 + rotation;
      ctx!.clearRect(0, 0, width, height);
      ctx!.strokeStyle = stroke;
      // The near and far edges twist through one another as the camera moves.

      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const angle = 6.3 * u + 0.63 * Math.sin(phase + 2 * u) + shift * 0.67;
        cos[i] = Math.cos(angle);
        sin[i] = Math.sin(angle);
        axis[i] =
          0.56 +
          0.31 * Math.cos(u * 4.25 - 0.3 + shift * 0.2) +
          0.09 * Math.sin(u * 7.1 + phase) +
          lift * 0.17;
      }
      for (let j = 0; j <= rails; j++) {
        const v = j / rails - 0.5;
        const hot = j === 2 || j === 23;
        ctx!.beginPath();
        const head = (time * (0.21 + j * 0.001) + j * 0.167) % 1;
        let hx = 0,
          hy = 0;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const z = v * cos[i]!;
          const projection = 1 / (1.22 + 0.48 * z);
          const x = width * (u * 1.24 - 0.12 + (0.12 * shift + 0.075) * z);
          const y = height * (axis[i]! + projection * (0.55 * v * sin[i]! + 0.17 * v * v));
          ctx!.lineTo(x, y);
          if (i === Math.round(head * steps)) {
            hx = x;
            hy = y;
          }
        }
        ctx!.globalAlpha = hot ? 0.86 : 0.13 + 0.19 * (v + 0.5);
        ctx!.lineWidth = hot ? 1.4 : 0.8;
        ctx!.stroke();
        if (!reduce.matches && j % 2 === 0) {
          ctx!.fillStyle = hot ? '#fff' : bright;
          ctx!.globalAlpha = 0.85 * Math.sin(head * Math.PI);
          ctx!.fillRect(hx, hy, hot ? 3 : 1.55, hot ? 2 : 1.35);
        }
      }
    }
    function resize() {
      cancelAnimationFrame(frame);
      const ratio = Math.min(1.6, window.devicePixelRatio || 1);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx!.setTransform(ratio, 0, 0, ratio, 0, 0);
      stroke = ctx!.createLinearGradient(0, 0, width, 0);
      stroke.addColorStop(0, accent + '00');
      stroke.addColorStop(0.31, accent + '44');
      stroke.addColorStop(0.59, accent);
      stroke.addColorStop(0.72, bright);
      stroke.addColorStop(1, bright + '00');
      last = 0;
      draw(performance.now());
    }
    function aim(e: PointerEvent) {
      if (reduce.matches || e.pointerType !== 'mouse') return;
      const box = panel.getBoundingClientRect();
      target = (2 * (e.clientX - box.x)) / box.width - 1;
      vertical = (2 * (e.clientY - box.y)) / box.height - 1;
    }
    function reset() {
      target = vertical = 0;
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    reduce.addEventListener('change', resize);
    panel.addEventListener('pointermove', aim);
    panel.addEventListener('pointerleave', reset);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      reduce.removeEventListener('change', resize);
      panel.removeEventListener('pointermove', aim);
      panel.removeEventListener('pointerleave', reset);
    };
  });
</script>

<canvas aria-hidden="true" bind:this={canvas}></canvas>

<style>
  canvas {
    position: absolute;
    pointer-events: none;
    inset: 0 auto auto 7%;
    width: 67%;
    height: 100%;
    mask-image: linear-gradient(90deg, transparent 11%, #000 55%, #000 70%, transparent 99%);
  }
  @container showroom (width < 710px) {
    canvas {
      inset: auto 0 0 auto;
      width: 80%;
      height: 47%;
      opacity: 0.48;
      mask-image: linear-gradient(110deg, transparent 40%, #000);
    }
  }
</style>
