import { ANGEL_FRAG, ANGEL_VERT } from "./angel-core-shader";
import { createInteraction } from "./angel-core-interaction";
import { drainRipple, getProfile, getVoiceAmplitude } from "./angel-core-state";

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    console.error("angel-core shader:", gl.getShaderInfoLog(sh));
  }
  return sh;
}

export function createAngelRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
  if (!gl) return () => {};

  const prog = gl.createProgram()!;
  const vs = compile(gl, gl.VERTEX_SHADER, ANGEL_VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, ANGEL_FRAG);
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error("angel-core link:", gl.getProgramInfoLog(prog));
  }
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const u = (n: string) => gl.getUniformLocation(prog, n);
  const uRes = u("uRes");
  const uTime = u("uTime");
  const uMouse = u("uMouse");
  const uEnergy = u("uEnergy");
  const uAmp = u("uAmp");
  const uTurb = u("uTurb");
  const uRipple = u("uRipple");
  const uTint = u("uTint");

  const resize = () => {
    // resolution-aware, capped so 4K stays at 60fps
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  };
  resize();
  window.addEventListener("resize", resize);

  const interaction = createInteraction(canvas);

  // eased visual state
  let energy = 0;
  let turb = 0;
  let amp = 0;
  const tint: [number, number, number] = [1, 1, 1];
  let ripple = { x: 0, y: 0, age: 99, strength: 0 };
  let clickBoost = 0;

  let raf = 0;
  const start = performance.now();
  let last = start;

  const loop = () => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = (now - start) / 1000;

    resize();
    interaction.update(dt);

    const p = getProfile();
    const k = 1 - Math.exp(-dt * 2.2);
    energy += (p.energy - energy) * k;
    turb += (p.turbulence - turb) * k;
    amp += (getVoiceAmplitude() - amp) * (1 - Math.exp(-dt * 9));
    for (let i = 0; i < 3; i++) tint[i] = (tint[i] ?? 1) + ((p.tint[i] ?? 1) - (tint[i] ?? 1)) * k;

    const req = drainRipple();
    if (req) {
      ripple = { x: req.x, y: req.y, age: 0, strength: req.strength };
      clickBoost = 0.35;
    }
    ripple.age += dt;
    clickBoost = Math.max(0, clickBoost - dt * 0.5);

    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, t);
    gl.uniform2f(uMouse, interaction.pointer.x, interaction.pointer.y);
    gl.uniform1f(uEnergy, Math.min(1.2, energy + clickBoost));
    gl.uniform1f(uAmp, amp);
    gl.uniform1f(uTurb, turb);
    gl.uniform4f(uRipple, ripple.x, ripple.y, ripple.age, ripple.strength);
    gl.uniform3f(uTint, tint[0], tint[1], tint[2]);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    raf = requestAnimationFrame(loop);
  };
  loop();

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    interaction.dispose();
    gl.deleteProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    gl.deleteBuffer(buf);
  };
}
