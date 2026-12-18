"use client";

import { useEffect, useRef, type ReactNode } from "react";

/*
 * Motion for the public landing page, ported from the Madar landing page design:
 *  - scroll story: the hero's giant hole shrinks into the black hole at the centre of the engines orbit, the hero fades,
 *    the orbit rings fade in and the four engines fly out from the centre into place, then their labels appear;
 *  - the black hole is a live WebGL shader (the design's fragment shader, plain WebGL, no library); the still image stays
 *    underneath until the first frame is drawn, and is the fallback if WebGL is missing or the context is lost;
 *  - engine images float gently and tilt toward the pointer.
 * Elements are found by data attributes inside the wrapper: data-hole, data-hero, data-orbit, data-stage, data-rings,
 * data-bh (+ canvas[data-bh-canvas], img[data-bh-still]), data-node (+ data-dx/data-dy), data-lab, data-tilt.
 * With prefers-reduced-motion everything stays still and fully visible.
 */

const VERT = "attribute vec2 p; varying vec2 v; void main(){ v = p; gl_Position = vec4(p, 0.0, 1.0); }";

// The design's black-hole shader (_bhFrag), unchanged except for the precision fallback and the final colour, which is
// written pre-multiplied (what the design's blending produced).
const FRAG = [
  "#ifdef GL_FRAGMENT_PRECISION_HIGH",
  "precision highp float;",
  "#else",
  "precision mediump float;",
  "#endif",
  "varying vec2 v; uniform float t;",
  "float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
  "float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }",
  "float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }",
  "vec3 ramp(float x){ vec3 c = mix(vec3(0.16, 0.09, 0.52), vec3(0.35, 0.24, 0.94), smoothstep(0.0, 0.35, x)); c = mix(c, vec3(0.49, 0.92, 1.0), smoothstep(0.3, 0.7, x)); return mix(c, vec3(1.0), smoothstep(0.7, 1.15, x)); }",
  "void main(){",
  "float cs = cos(0.14), sn = sin(0.14); vec2 p = vec2(cs * v.x - sn * v.y, sn * v.x + cs * v.y);",
  "float r = length(p), a = atan(p.y, p.x), r0 = 0.19;",
  "float hole = 1.0 - smoothstep(r0 * 0.96, r0 * 1.0, r);",
  "float dop = 0.62 + 0.38 * (-p.x / max(r, 0.001));",
  "float st = fbm(vec2(cos(a + t * 0.35), sin(a + t * 0.35)) * 2.6 + r * 22.0);",
  "float ring = exp(-pow((r - r0 * 1.07) / (r0 * 0.045), 2.0)) * 1.3;",
  "float halo = exp(-pow((r - r0 * 1.5) / (r0 * 0.38), 2.0)) * (0.35 + 0.95 * st);",
  "float glow = exp(-(r - r0) / (r0 * 1.5)) * 0.3 * step(r0 * 0.99, r);",
  "float back = (ring + halo) * dop * (1.0 - hole) + glow * (1.0 - hole);",
  "vec2 q = vec2(p.x, (p.y + r0 * 0.12) / 0.15); float rd = length(q), aq = atan(q.y, q.x);",
  "float sd = fbm(vec2(cos(aq - t * 0.5), sin(aq - t * 0.5)) * 3.0 + rd * 13.0);",
  "float band = smoothstep(r0 * 1.2, r0 * 1.45, rd) * (1.0 - smoothstep(r0 * 2.2, r0 * 4.6, rd));",
  "float disk = band * (0.45 + 1.2 * sd) * (0.6 + 0.4 * (-q.x / max(rd, 0.001))) * 1.7 * exp(-abs(p.y + r0 * 0.12) / (r0 * 0.5));",
  "float vis = p.y < -r0 * 0.12 ? 1.0 : (1.0 - hole);",
  "float I = back + disk * vis;",
  "vec3 col = ramp(I) * min(I * 1.2, 1.0);",
  "float al = clamp(hole * (1.0 - min(disk * vis, 1.0)) + min(I * 1.5, 1.0), 0.0, 1.0);",
  "al *= 1.0 - smoothstep(0.86, 1.0, length(v));",
  "gl_FragColor = vec4(col / max(al, 0.001) * al, al);",
  "}",
].join("\n");

const sm = (x: number) => {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
};

type Hole = { draw: (t: number, px: number) => void; lost: () => boolean; dispose: () => void };

function startHole(canvas: HTMLCanvasElement): Hole | null {
  let gl: WebGLRenderingContext | null = null;
  try {
    gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
  } catch {
    return null;
  }
  if (!gl) return null;
  const g = gl;
  const shader = (type: number, src: string) => {
    const s = g.createShader(type);
    if (!s) throw new Error("shader");
    g.shaderSource(s, src);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  try {
    const prog = g.createProgram();
    if (!prog) return null;
    g.attachShader(prog, shader(g.VERTEX_SHADER, VERT));
    g.attachShader(prog, shader(g.FRAGMENT_SHADER, FRAG));
    g.linkProgram(prog);
    if (!g.getProgramParameter(prog, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(prog) ?? "link");
    g.useProgram(prog);
    const buf = g.createBuffer();
    g.bindBuffer(g.ARRAY_BUFFER, buf);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), g.STATIC_DRAW);
    const loc = g.getAttribLocation(prog, "p");
    g.enableVertexAttribArray(loc);
    g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
    const tLoc = g.getUniformLocation(prog, "t");
    return {
      draw(t, px) {
        if (canvas.width !== px) {
          canvas.width = px;
          canvas.height = px;
        }
        g.viewport(0, 0, px, px);
        g.clearColor(0, 0, 0, 0);
        g.clear(g.COLOR_BUFFER_BIT);
        g.uniform1f(tLoc, t);
        g.drawArrays(g.TRIANGLES, 0, 6);
      },
      lost: () => g.isContextLost(),
      dispose: () => g.getExtension("WEBGL_lose_context")?.loseContext(),
    };
  } catch (e) {
    console.warn("Madar black hole: using the still image", e);
    return null;
  }
}

export function LandingMotion({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const one = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s);
    const all = <T extends Element = HTMLElement>(s: string) => Array.from(root.querySelectorAll<T>(s));

    const hole = one("[data-hole]");
    const hero = one("[data-hero]");
    const stage = one("[data-stage]");
    const rings = one("[data-rings]");
    const bh = one("[data-bh]");
    const nodes = all("[data-node]");
    const labs = all("[data-lab]");
    const canvas = one<HTMLCanvasElement>("canvas[data-bh-canvas]");
    const still = one("img[data-bh-still]");
    const tilts = all("[data-tilt]").map((el, i) => ({ el, rx: 0, ry: 0, phase: i * 1.37 }));

    // ---- Scroll story (the design's sync()) -------------------------------------------------------------------
    const show = (el: HTMLElement, o: number) => {
      el.style.opacity = o.toFixed(3);
      el.style.visibility = o < 0.02 ? "hidden" : "";
    };
    const sync = () => {
      if (!hole || !bh) return;
      const W = root.offsetWidth;
      const narrow = W < 1100;
      const z = !narrow && W < 1440 ? W / 1440 : 1;
      if (stage) stage.style.zoom = z < 1 ? z.toFixed(4) : "";
      const rect = root.getBoundingClientRect();
      const scrolled = Math.max(0, -rect.top);
      const vh = window.innerHeight;
      if (mq.matches || vh >= root.offsetHeight - 300) {
        hole.style.transform = "none";
        hole.style.opacity = "1";
        if (hero) hero.style.opacity = "1";
        bh.style.opacity = "1";
        bh.style.transform = "none";
        if (rings) rings.style.opacity = "1";
        for (const n of nodes) {
          show(n, 1);
          n.style.transform = "none";
        }
        for (const l of labs) show(l, 1);
        return;
      }
      const br = bh.getBoundingClientRect();
      const cy = br.top - rect.top + br.height / 2; // black hole centre in page coordinates (scale is around the centre)
      const end = Math.max(300, cy - vh * 0.5);
      const s1 = Math.max(0.02, ((narrow ? bh.offsetWidth : 900 * z) * 0.1733) / 2700);
      const p = sm(scrolled / (end * 0.72));
      const s = 1 + (s1 - 1) * p;
      hole.style.transform = `translateY(${(p * (cy - 300 - 1350 * s1)).toFixed(1)}px) scale(${s.toFixed(4)})`;
      hole.style.opacity = (1 - sm((p - 0.88) / 0.12)).toFixed(3);
      if (hero) hero.style.opacity = (1 - sm(scrolled / 380)).toFixed(3);
      const b = sm((p - 0.8) / 0.2);
      bh.style.opacity = b.toFixed(3);
      bh.style.transform = `scale(${(0.55 + 0.45 * b).toFixed(3)})`;
      const p2 = Math.max(0, Math.min(1, (scrolled - end * (narrow ? 0.5 : 0.66)) / (end * (narrow ? 0.45 : 0.32))));
      if (rings) rings.style.opacity = sm(p2 * 1.6).toFixed(3);
      nodes.forEach((n, i) => {
        const e = sm((p2 - i * 0.1) / 0.7);
        const dx = Number(n.dataset.dx) * (1 - e);
        const dy = Number(n.dataset.dy) * (1 - e);
        show(n, Math.min(1, e * 3));
        n.style.transform = narrow ? `scale(${(0.5 + 0.5 * e).toFixed(3)})` : `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${(0.12 + 0.88 * e).toFixed(3)})`;
        if (labs[i]) show(labs[i], sm((e - 0.7) / 0.3));
      });
    };

    let queued = 0;
    const onScroll = () => {
      if (queued) return;
      queued = requestAnimationFrame(() => {
        queued = 0;
        sync();
      });
    };

    // ---- Live black hole + floating, pointer-tilted engine images ----------------------------------------------
    let gl: Hole | null = null;
    let raf = 0;
    const t0 = performance.now();
    const ptr = { x: 0, y: 0, on: false };
    const onMove = (e: PointerEvent) => {
      ptr.x = e.clientX;
      ptr.y = e.clientY;
      ptr.on = e.pointerType === "mouse";
    };
    // The still image and the live canvas never show together. A canvas whose WebGL context is lost is painted by
    // Chrome as a white box with a sad-face icon, so it must be hidden whenever the still image is the one showing.
    const showStill = (on: boolean) => {
      if (still) still.style.opacity = on ? "1" : "0";
      if (canvas) canvas.style.visibility = on ? "hidden" : "";
    };
    // The GPU can drop the context (sleep/wake, GPU switch, too many WebGL pages). Show the still image, let the
    // browser restore the context (preventDefault), and start drawing again once it does.
    const onLost = (e: Event) => {
      e.preventDefault();
      gl = null;
      showStill(true);
    };
    const onRestored = () => {
      if (!raf || !canvas) return;
      gl = startHole(canvas);
      if (!gl) showStill(true);
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const t = (now - t0) / 1000;
      const vh = window.innerHeight;
      if (gl && canvas && bh) {
        if (gl.lost()) {
          gl = null;
          showStill(true);
        } else {
          const r = canvas.getBoundingClientRect();
          const visible = r.width > 0 && r.bottom > -80 && r.top < vh + 80 && Number(bh.style.opacity || "1") > 0.01;
          if (visible) {
            const S = window.innerWidth < 760 ? 400 : 640;
            gl.draw(t, Math.min(S, Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1))));
            showStill(false);
          }
        }
      }
      for (const it of tilts) {
        const r = it.el.getBoundingClientRect();
        if (!r.width || r.bottom < -80 || r.top > vh + 80) continue;
        let tx = 0;
        let ty = 0;
        if (ptr.on) {
          tx = Math.max(-1, Math.min(1, (ptr.x - (r.left + r.width / 2)) / 520));
          ty = Math.max(-1, Math.min(1, (ptr.y - (r.top + r.height / 2)) / 520));
        }
        it.rx += (ty * 0.62 - it.rx) * 0.1;
        it.ry += (tx * 0.95 - it.ry) * 0.1;
        const float = Math.sin(t * 0.8 + it.phase) * 5;
        const roll = Math.sin(t * 0.3 + it.phase) * 2;
        it.el.style.transform = `translate(${(it.ry * 14).toFixed(1)}px,${(it.rx * 14 + float).toFixed(1)}px) perspective(700px) rotateX(${(-it.rx * 12).toFixed(2)}deg) rotateY(${(it.ry * 16).toFixed(2)}deg) rotate(${roll.toFixed(2)}deg)`;
      }
    };

    const startMotion = () => {
      if (raf) return;
      if (!gl && canvas) {
        gl = startHole(canvas);
        if (!gl) showStill(true);
      }
      window.addEventListener("pointermove", onMove, { passive: true });
      raf = requestAnimationFrame(frame);
    };
    const stopMotion = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      window.removeEventListener("pointermove", onMove);
      showStill(true);
      for (const it of tilts) it.el.style.transform = "";
    };
    const onMotionPref = () => {
      if (mq.matches) stopMotion();
      else startMotion();
      sync();
    };

    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", onScroll);
    mq.addEventListener("change", onMotionPref);
    canvas?.addEventListener("webglcontextlost", onLost);
    canvas?.addEventListener("webglcontextrestored", onRestored);
    sync();
    if (!mq.matches) startMotion();

    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
      mq.removeEventListener("change", onMotionPref);
      canvas?.removeEventListener("webglcontextlost", onLost);
      canvas?.removeEventListener("webglcontextrestored", onRestored);
      if (queued) cancelAnimationFrame(queued);
      stopMotion();
      gl?.dispose();
    };
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
