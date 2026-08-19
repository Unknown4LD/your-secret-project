import { useEffect, useRef } from "react";

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `#version 300 es
precision highp float;
out vec4 outColor;
uniform vec2 uRes;
uniform float uTime;

// ---------- noise ----------
vec3 hash3(vec3 p){
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)),
           dot(p, vec3(269.5, 183.3, 246.1)),
           dot(p, vec3(113.5, 271.9, 124.6)));
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}

float gnoise(vec3 p){
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dot(hash3(i + vec3(0,0,0)), f - vec3(0,0,0)),
                     dot(hash3(i + vec3(1,0,0)), f - vec3(1,0,0)), u.x),
                 mix(dot(hash3(i + vec3(0,1,0)), f - vec3(0,1,0)),
                     dot(hash3(i + vec3(1,1,0)), f - vec3(1,1,0)), u.x), u.y),
             mix(mix(dot(hash3(i + vec3(0,0,1)), f - vec3(0,0,1)),
                     dot(hash3(i + vec3(1,0,1)), f - vec3(1,0,1)), u.x),
                 mix(dot(hash3(i + vec3(0,1,1)), f - vec3(0,1,1)),
                     dot(hash3(i + vec3(1,1,1)), f - vec3(1,1,1)), u.x), u.y), u.z);
}

float fbm(vec3 p){
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 3; i++){
    s += a * gnoise(p);
    p *= 2.02;
    a *= 0.5;
  }
  return s;
}

mat3 rotY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.0,-s, 0.0,1.0,0.0, s,0.0,c); }
mat3 rotX(float a){ float c=cos(a), s=sin(a); return mat3(1.0,0.0,0.0, 0.0,c,-s, 0.0,s,c); }

// slow, water-like domain warping — large smooth sheets, not fine smoke
float wisps(vec3 p, float t){
  vec3 q = vec3(gnoise(p + vec3(0.0, 0.0, t * 0.10)),
                gnoise(p + vec3(5.2, 1.3, -t * 0.08)),
                gnoise(p + vec3(1.7, 9.2, t * 0.06)));
  return gnoise(p + 1.3 * q) + 0.35 * gnoise(p * 2.1 + 2.0 * q);
}

// a single smooth flowing sheet at an iso-level of the field
float sheet(float n, float level, float w){
  float d = (n - level) / w;
  return exp(-d * d);
}


// ---------- the plasma orb, as a reusable function so water can reflect it ----------
vec3 orb(vec2 uv, float t){
  float r = length(uv);
  float R = 0.40;
  vec3 col = vec3(0.0);

  // ---- outer atmospheric glow (tight, so the field stays black) ----
  float g = exp(-max(r - R, 0.0) * 16.0);
  vec3 glowCol = mix(vec3(0.60, 0.03, 0.30), vec3(0.20, 0.06, 0.80), 0.5 + 0.5 * sin(atan(uv.y, uv.x) + t * 0.2));
  col += glowCol * g * 0.30;

  if (r < R * 1.03) {
    float z = sqrt(max(R * R - r * r, 0.0));
    vec3 sp = vec3(uv, z) / R;                 // front of sphere
    vec3 sp2 = vec3(uv, -z) / R;               // back of sphere
    mat3 rot = rotY(t * 0.09) * rotX(sin(t * 0.06) * 0.30);
    vec3 pf = rot * sp;
    vec3 pb = rot * sp2;

    float nf = wisps(pf * 0.75, t);
    float nb = wisps(pb * 0.75, t * 0.85 + 4.0);

    // a few wide, liquid sheets — the interior stays mostly empty
    float rf1 = sheet(nf, 0.00, 0.055);
    float rf2 = sheet(nf, 0.26, 0.040);
    float rb1 = sheet(nb, -0.14, 0.050);

    float fres = pow(clamp(1.0 - z / R, 0.0, 1.0), 1.2);
    float shell = 0.30 + 1.00 * fres;

    float df = (rf1 + rf2 * 0.75) * shell;
    float db = rb1 * (0.18 + 0.6 * fres) * 0.45;

    // deep blue -> violet -> hot magenta
    vec3 c1 = vec3(0.12, 0.28, 1.00);
    vec3 c2 = vec3(0.60, 0.10, 1.00);
    vec3 c3 = vec3(1.00, 0.08, 0.45);
    float hf = clamp(0.5 + 0.9 * nf + 0.30 * sin(atan(uv.y, uv.x) * 1.4 + t * 0.25), 0.0, 1.0);
    float hb = clamp(0.5 + 0.9 * nb, 0.0, 1.0);
    vec3 colF = hf < 0.5 ? mix(c1, c2, hf * 2.0) : mix(c2, c3, (hf - 0.5) * 2.0);
    vec3 colB = hb < 0.5 ? mix(c1, c2, hb * 2.0) : mix(c2, c3, (hb - 0.5) * 2.0);

    float inside = smoothstep(R, R - 0.005, r);
    col += (colF * df * 1.35 + colB * db) * inside;

    // bright filament cores
    float hot = pow(rf1, 3.0) * (0.4 + 0.8 * fres);
    col += mix(vec3(0.85, 0.90, 1.0), vec3(1.0, 0.60, 0.90), 0.5 + 0.5 * nf) * hot * 0.7 * inside;

    // ---- thin bright rim (bubble skin) ----
    float rim = smoothstep(0.009, 0.0, abs(r - R));
    float rimHue = 0.5 + 0.5 * sin(atan(uv.y, uv.x) * 1.3 + t * 0.3);
    vec3 rimCol = mix(vec3(1.0, 0.22, 0.50), vec3(0.40, 0.45, 1.0), rimHue);
    col += rimCol * rim * 1.9;
    col += rimCol * smoothstep(0.040, 0.0, abs(r - R)) * 0.35;
  }
  return col;
}

// ---------- water surface ----------
// height field of the ocean in "plane" space (x = across, y = distance)
float waveField(vec2 p, float t){
  float h = 0.0;
  h += 0.60 * sin(p.y * 7.0 - t * 1.30 + sin(p.x * 3.1 + t * 0.5) * 0.8);
  h += 0.35 * sin(p.y * 13.0 - t * 1.90 + cos(p.x * 5.7 - t * 0.4) * 1.1);
  h += 0.22 * sin((p.x * 6.3 + p.y * 9.1) - t * 1.10);
  h += 0.80 * fbm(vec3(p.x * 3.0, p.y * 4.0, t * 0.35));
  h += 0.35 * fbm(vec3(p.x * 9.0, p.y * 11.0, t * 0.75));
  return h;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  float t = uTime;

  // orb sits a little above centre so the sea has room
  float S = 0.58;                                  // orb scale
  vec2 ouv = (uv - vec2(0.0, 0.02)) / S;
  float horizon = -0.28;

  vec3 col = orb(ouv, t);

  if (uv.y < horizon) {
    float d = horizon - uv.y;                       // screen distance below the waterline
    float persp = 1.0 / (d * 6.0 + 0.10);           // near = stretched, far = compressed
    vec2 wp = vec2(uv.x * persp * 0.55, persp * 0.22 - t * 0.045);

    // surface slope -> reflection distortion
    float e = 0.006;
    float h  = waveField(wp, t);
    float hx = waveField(wp + vec2(e, 0.0), t) - h;
    float hy = waveField(wp + vec2(0.0, e), t) - h;
    vec2 slope = vec2(hx, hy) / e;

    float rough = 0.0035 + 0.020 / (persp * 2.0 + 1.0);
    vec2 off = vec2(slope.x, slope.y * 0.7) * rough * 0.030;

    // mirrored sample of the orb, wobbled by the surface
    vec2 ruv = (vec2(uv.x + off.x, horizon + (horizon - uv.y) * 0.95 + off.y) - vec2(0.0, 0.02)) / S;
    vec3 refl = orb(ruv, t);

    // reflections dim and smear with distance from the waterline
    float fade = exp(-d * 2.6);
    col = refl * (0.55 + 0.45 * fade) * (0.35 + 0.65 * fade);

    // deep water body tint, lit from the core above
    float lat = exp(-abs(uv.x) * 1.6);
    col += vec3(0.05, 0.02, 0.14) * fade * 1.2 * lat;

    // specular glints riding the wave crests
    float crest = clamp(h * 0.55 + 0.5, 0.0, 1.0);
    float spark = pow(crest, 9.0) * exp(-d * 3.2) * lat;
    col += mix(vec3(0.55, 0.35, 1.0), vec3(1.0, 0.45, 0.80), 0.5 + 0.5 * sin(uv.x * 7.0 + t * 0.6)) * spark * 1.25;

    // fine chop sparkle far out
    float chop = pow(clamp(fbm(vec3(wp * 26.0, t * 1.2)) * 1.6 + 0.5, 0.0, 1.0), 12.0);
    col += vec3(0.75, 0.65, 1.0) * chop * exp(-d * 1.4) * 0.5;

    // caustic ripple rings spreading from directly under the core
    float ring = sin(length(vec2(uv.x * 1.6, d * 3.0)) * 26.0 - t * 2.2);
    col += vec3(0.35, 0.18, 0.85) * pow(max(ring, 0.0), 6.0) * exp(-d * 4.0) * lat * 0.18;

    // waterline contact glow
    col += vec3(0.85, 0.35, 0.95) * exp(-d * 46.0) * 0.55 * exp(-abs(uv.x) * 2.2);
  } else {
    // faint haze just above the sea, lit by the core
    col += vec3(0.10, 0.03, 0.22) * exp(-(uv.y - horizon) * 9.0) * exp(-abs(uv.x) * 1.8) * 0.5;
  }

  // subtle dithering to kill banding, keep background pure black
  float dd = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  col += dd * 0.004;

  col = col / (1.0 + col * 0.55);          // tone map
  col = pow(max(col, 0.0), vec3(0.85));
  outColor = vec4(col, 1.0);
}

`;

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(sh));
  }
  return sh;
}

export function PlasmaCore() {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
    if (!gl) return;

    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, "uRes");
    const uTime = gl.getUniformLocation(prog, "uTime");

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(canvas.clientWidth * dpr);
      canvas.height = Math.floor(canvas.clientHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize);

    let raf = 0;
    const start = performance.now();
    const loop = () => {
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, (performance.now() - start) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(loop);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      gl.deleteProgram(prog);
      gl.deleteBuffer(buf);
    };
  }, []);

  return <canvas ref={ref} className="h-full w-full block" aria-hidden="true" />;
}

export default PlasmaCore;
