/**
 * The pencil of /consulting: one object in 3D, on a small canvas that moves with its tip. A shader
 * finds the pencil in each pixel from its shape alone (a hexagon cut by a cone, a ring of metal and
 * an eraser), so there is no model and no 3D library. It has the look of the drawings on the page:
 * an ink line around flat colors, and dots for the shade on the paper.
 *
 * The tip is always in the middle of the canvas, so the ink comes out exactly there. Springs move
 * the hand: the tail comes after the tip, and the pencil bounces a little when it is put down.
 *
 * The idea of a 3D pencil that writes on a page is from the landing page of Grim
 * (https://github.com/anomalyco/grim). Its code has no license, so nothing here is from it.
 */
import { reducedMotion } from "@multiverse/ui/dither"

export interface Pose {
  /** The tip, in CSS pixels from the corner of the box that it is in, and its height above the paper. */
  x: number
  y: number
  z: number
  /** Where the tail points, in radians: 0 is right, and more is down. */
  turn: number
  /** How far the pencil stands up, in radians: 0 lies on the paper. */
  lean: number
  roll: number
}

/** The pencil is 25.6 radii long. The canvas has room for it on every side of the tip. */
const LONG = 25.6
const ROOM = 31

const VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = vec4(corner * 4.0 - 1.0, 0.0, 1.0);
}`

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size;    // of the canvas, in device pixels
uniform float unit;   // device pixels in one radius of the pencil
uniform float cell;   // device pixels in one dot of the shade
uniform vec2 origin;  // the tip on the card, in device pixels: the dots stay on the paper
uniform vec3 axis;    // from the tip to the tail
uniform float high;
uniform float roll;
uniform float dark;
out vec4 color;

const float EYE = 210.0;
const vec3 LIGHT = normalize(vec3(-0.3, -0.46, 1.0));
const vec3 INK = vec3(0.094, 0.094, 0.106);
mat3 hand;

// The distance to the pencil, and in y the part that is there:
// 0 paint, 1 wood, 2 lead, 3 metal, 4 eraser.
vec2 shape(vec3 p) {
  vec3 q = p * hand;
  float r = length(q.xz);
  vec2 h = abs(q.xz);
  float hex = max(h.x * 0.866 + h.y * 0.5, h.y) - 0.87;
  float cone = (r - 0.09 - q.y * 0.2) * 0.98;
  float body = max(max(hex, cone), max(-q.y, q.y - 21.0));
  vec2 best = vec2(body, cone > hex ? (q.y < 1.55 ? 2.0 : 1.0) : 0.0);
  float ridge = 0.97 + 0.05 * step(0.5, fract(q.y * 1.35));
  float metal = max(r - ridge, abs(q.y - 22.0) - 1.15);
  if (metal < best.x) best = vec2(metal, 3.0);
  vec2 e = vec2(r - 0.62, abs(q.y - 23.6) - 1.7);
  float eraser = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.28;
  if (eraser < best.x) best = vec2(eraser, 4.0);
  return best;
}

float bayer(vec2 p) {
  ivec2 c = ivec2(mod(p, 4.0));
  int x = c.x ^ c.y;
  int v = ((x & 1) << 3) | ((c.y & 1) << 2) | (x & 2) | ((c.y & 2) >> 1);
  return (float(v) + 0.5) / 16.0;
}

void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 px = at - size * 0.5;
  vec2 paper = px / unit;

  // The axes of the pencil: its length is y, and the roll turns the other two.
  vec3 side = normalize(abs(axis.z) > 0.999 ? vec3(1, 0, 0) : cross(axis, vec3(0, 0, 1)));
  vec3 up = cross(side, axis);
  float c = cos(roll), s = sin(roll);
  hand = mat3(side * c + up * s, axis, up * c - side * s);

  vec3 tip = vec3(0, 0, high);
  vec3 eye = vec3(0, 0, EYE);
  vec3 ray = normalize(vec3(paper, 0.0) - eye);

  // Far from the pencil there is nothing to look for.
  vec3 tail = tip + axis * ${LONG.toFixed(1)};
  vec2 to = tail.xy * EYE / (EYE - tail.z);
  float along = clamp(dot(paper, to) / max(dot(to, to), 1e-4), 0.0, 1.0);
  float near = length(paper - to * along);

  float line = 1.45 * cell * 0.5 / unit;
  float least = 1e3;
  vec4 found = vec4(0);
  if (near < 2.2) {
    float t = (EYE - tail.z - 2.5) / -ray.z;
    float end = (EYE - max(high - 1.5, -1.0)) / -ray.z;
    for (int i = 0; i < 72 && t < end; i++) {
      vec3 p = eye + ray * t - tip;
      float d = shape(p).x;
      least = min(least, d);
      if (d < 0.004) {
        vec2 hit = shape(p);
        vec2 n = vec2(0.02, -0.02);
        vec3 normal = normalize(
          n.xyy * shape(p + n.xyy).x + n.yyx * shape(p + n.yyx).x +
          n.yxy * shape(p + n.yxy).x + n.xxx * shape(p + n.xxx).x);
        float light = dot(normal, LIGHT);
        vec3 q = p * hand;
        vec3 base = vec3(0.918, 0.702, 0.031);
        if (hit.y == 1.0) base = vec3(0.93, 0.80, 0.60) - 0.05 * step(0.62, fract(q.x * 1.7 + q.z * 2.3));
        if (hit.y == 2.0) base = vec3(0.153, 0.278, 0.722);
        if (hit.y == 3.0) base = vec3(0.80, 0.81, 0.84);
        if (hit.y == 4.0) base = vec3(0.95, 0.63, 0.53);
        // Flat tones, as in the drawings: light, middle and shade.
        float tone = light > 0.86 ? 1.10 : light > 0.45 ? 0.97 : 0.74;
        if (hit.y == 3.0) tone += 0.16 * step(0.94, light);
        found = vec4(min(base * tone, 1.0), 1.0);
        break;
      }
      t += max(d * 0.86, 0.01);
    }
    if (found.a == 0.0) {
      float edge = 1.0 / unit;
      found = vec4(INK, 1.0 - smoothstep(line - edge * 0.6, line + edge * 0.6, least));
      found.rgb *= found.a;
    }
  }

  // The shade: how close the way to the light comes to the pencil. Higher up it is softer.
  vec3 from = vec3(paper, 0.0) - tip;
  float al = dot(axis, LIGHT), fa = dot(from, axis), fl = dot(from, LIGHT);
  float part = clamp((fa - al * fl) / max(1.0 - al * al, 1e-3), 0.3, ${(LONG - 0.6).toFixed(1)});
  vec3 there = axis * part;
  float way = max(dot(there - from, LIGHT), 0.0);
  float gap = length(from + LIGHT * way - there);
  float soft = 0.12 + way * 0.085;
  float thick = min(1.0, 0.16 + part * 0.2);
  float shade = (1.0 - smoothstep(thick - soft, thick + soft, gap)) * mix(0.62, 0.16, clamp(way / 20.0, 0.0, 1.0));
  vec2 dot_ = floor((at - size * 0.5 + origin) / cell);
  float on = step(bayer(dot_), shade) * mix(0.5, 0.85, dark);
  vec4 under = vec4(mix(INK, vec3(0.0), dark) * on, on);

  color = found + under * (1.0 - found.a);
}`

/**
 * Makes the program of the shaders. The browser can do that work next to the page
 * (`KHR_parallel_shader_compile`), so the page does not wait for it: on a phone it takes a while.
 */
async function program(gl: WebGL2RenderingContext) {
  const made = gl.createProgram()
  const shaders = (
    [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const
  ).map(([type, source]) => {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(made, shader)
    return shader
  })
  gl.linkProgram(made)
  const parallel = gl.getExtension("KHR_parallel_shader_compile")
  if (parallel)
    while (!gl.getProgramParameter(made, parallel.COMPLETION_STATUS_KHR)) {
      if (gl.isContextLost()) throw new Error("lost")
      await new Promise((done) => setTimeout(done, 30))
    }
  if (!gl.getProgramParameter(made, gl.LINK_STATUS))
    throw new Error(
      shaders.map((shader) => gl.getShaderInfoLog(shader)).join("") ||
        (gl.getProgramInfoLog(made) ?? "program"),
    )
  return made
}

/** Draws a pose on `canvas`. Nothing comes back from a browser without WebGL 2. */
async function createPainter(canvas: HTMLCanvasElement) {
  // After the first picture of the page: the page does not need the pencil for that.
  await new Promise((done) => setTimeout(done, 0))
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false })
  if (!gl) return
  let made: WebGLProgram
  try {
    made = await program(gl)
  } catch (error) {
    console.warn("The pencil has no 3D here.", error)
    return
  }
  gl.useProgram(made)
  gl.bindVertexArray(gl.createVertexArray())
  const at = (name: string) => gl.getUniformLocation(made, name)
  const [size, unit, cell, origin, axis, high, roll, dark] = [
    "size",
    "unit",
    "cell",
    "origin",
    "axis",
    "high",
    "roll",
    "dark",
  ].map(at)
  return (pose: Pose, radius: number) => {
    const scale = Math.min(devicePixelRatio || 1, 2)
    const side = Math.round(ROOM * 2 * radius * scale)
    if (canvas.width !== side) canvas.width = canvas.height = side
    gl.viewport(0, 0, side, side)
    gl.uniform2f(size!, side, side)
    gl.uniform1f(unit!, radius * scale)
    gl.uniform1f(cell!, 2 * scale)
    gl.uniform2f(origin!, Math.round(pose.x * scale), Math.round(pose.y * scale))
    const flat = Math.cos(pose.lean)
    gl.uniform3f(axis!, flat * Math.cos(pose.turn), flat * Math.sin(pose.turn), Math.sin(pose.lean))
    gl.uniform1f(high!, pose.z / radius)
    gl.uniform1f(roll!, pose.roll)
    gl.uniform1f(dark!, getComputedStyle(canvas).colorScheme.includes("dark") ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}

/** How fast a part follows, and how much it swings: a spring for each number of the pose. */
type Spring = readonly [speed: number, damping: number]
const HANDS = {
  /** The tip stays with the ink, and the tail swings behind it. */
  write: { tip: [75, 1], z: [38, 0.9], tail: [15, 0.55] },
  /** From one place to another. */
  go: { tip: [11, 0.92], z: [12, 0.8], tail: [9, 0.6] },
  /** Put down on the paper. */
  rest: { tip: [8.5, 0.95], z: [13, 0.5], tail: [8, 0.62] },
} as const satisfies Record<string, Record<string, Spring>>
export type Hand = keyof typeof HANDS
const KEYS = ["x", "y", "z", "turn", "lean", "roll"] as const

/**
 * Puts a pencil in the place of `flat`, the drawing that a browser without WebGL 2 keeps. `radius`
 * is half the width of the pencil, in CSS pixels.
 */
export function createPencil(flat: SVGSVGElement, radius: () => number) {
  const canvas = document.createElement("canvas")
  canvas.className = "pencil"
  canvas.ariaHidden = "true"
  let paint: Awaited<ReturnType<typeof createPainter>>
  /** A pencil that has no place yet is not in view. */
  let placed = false
  const ready = createPainter(canvas).then((painter) => {
    if (!painter) return
    paint = painter
    flat.replaceWith(canvas)
    if (placed) draw()
  })
  canvas.addEventListener("webglcontextlost", () => {
    paint = undefined
    canvas.replaceWith(flat)
    draw()
  })

  const now: Pose = { x: 0, y: 0, z: 0, turn: 0, lean: 0, roll: 0 }
  const speed: Pose = { ...now }
  let to: Pose = { ...now }
  let hand: Hand = "go"
  let frame = 0
  let last = 0

  function draw() {
    placed = true
    const r = radius()
    const element: HTMLElement | SVGSVGElement = paint ? canvas : flat
    element.style.width = `${paint ? ROOM * 2 * r : LONG * r}px`
    if (paint) {
      canvas.style.height = canvas.style.width
      // On whole device pixels, so the lines of the drawing stay sharp.
      const scale = devicePixelRatio || 1
      const x = Math.round((now.x - ROOM * r) * scale) / scale
      const y = Math.round((now.y - ROOM * r) * scale) / scale
      canvas.style.transform = `translate(${x}px, ${y}px)`
      paint(now, r)
    } else
      flat.style.transform = `translate(${now.x}px, ${now.y - now.z * 0.5}px) translateY(-50%) rotate(${now.turn}rad) scaleX(${0.45 + 0.55 * Math.cos(now.lean)})`
  }

  function step(time: number) {
    let left = Math.min(0.05, (time - last) / 1000)
    last = time
    const { tip, z, tail } = HANDS[hand]
    const springs: Record<keyof Pose, Spring> = {
      x: tip,
      y: tip,
      z,
      turn: tail,
      lean: tail,
      roll: tail,
    }
    while (left > 0) {
      const dt = Math.min(left, 1 / 240)
      left -= dt
      // The tail comes after the tip: it leans away from where the hand goes.
      const pull = Math.max(-0.42, Math.min(0.42, speed.x * -0.00034))
      const lift = Math.max(-0.2, Math.min(0.2, speed.y * -0.00028))
      for (const key of KEYS) {
        const goal = to[key] + (key === "turn" ? pull : key === "lean" && to.lean > 0.3 ? lift : 0)
        const [w, damping] = springs[key]
        speed[key] += (w * w * (goal - now[key]) - 2 * damping * w * speed[key]) * dt
        now[key] += speed[key] * dt
      }
      // The paper stops it, and it bounces a little.
      const floor = Math.cos(Math.min(1.57, Math.abs(now.lean))) > 0.98 ? radius() * 0.87 : 0
      if (now.z < floor) {
        now.z = floor
        speed.z *= -0.3
      }
    }
    const still = KEYS.every((key) => {
      const small = key === "x" || key === "y" || key === "z" ? 0.15 : 0.004
      return Math.abs(to[key] - now[key]) < small && Math.abs(speed[key]) < small * 12
    })
    if (still) {
      Object.assign(now, to)
      for (const key of KEYS) speed[key] = 0
    }
    draw()
    frame = still ? 0 : requestAnimationFrame(step)
  }

  return {
    now,
    /** Moves the pencil there. What is not in `place` stays the goal. */
    to(place: Partial<Pose>, how: Hand) {
      to = { ...to, ...place }
      hand = how
      if (reducedMotion()) {
        Object.assign(now, to)
        return draw()
      }
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(step)
    },
    /** Puts the pencil there at once. */
    set(place: Partial<Pose>) {
      to = { ...to, ...place }
      Object.assign(now, to)
      for (const key of KEYS) speed[key] = 0
      draw()
    },
    /** Draws it again, for a new theme or a new size. */
    draw: () => placed && draw(),
    /** The pencil in 3D is there, or the browser has none. */
    ready,
    get shape() {
      return paint ? canvas : flat
    },
  }
}

export type Pencil = ReturnType<typeof createPencil>
