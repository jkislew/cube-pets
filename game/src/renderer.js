// A compact hand-written WebGL 1 renderer: one flat-colour solid shader for the
// island (and the far islets drifting beyond it) plus everything that moves on
// it, and one fullscreen sky shader with a sun, a moon and procedural stars.
// No textures, no libraries.

import { WORLD, SKY } from './config.js';
import * as mat4 from './mat4.js';
import { meshChunk } from './mesher.js';

const SOLID_VERT = `
attribute vec3 aPos;
attribute vec3 aColor;
attribute float aGlow;
uniform mat4 uViewProj;
uniform vec3 uEye;
varying vec3 vColor;
varying float vGlow;
varying float vDistance;
void main() {
  vec4 view = uViewProj * vec4(aPos, 1.0);
  gl_Position = view;
  vColor = aColor;
  vGlow = aGlow;
  vDistance = length(aPos - uEye);
}`;

const SOLID_FRAG = `
precision mediump float;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
varying vec3 vColor;
varying float vGlow;
varying float vDistance;
void main() {
  float fog = smoothstep(uFogNear, uFogFar, vDistance) * (1.0 - vGlow * 0.72);
  gl_FragColor = vec4(mix(vColor, uFogColor, fog), 1.0);
}`;

const SKY_VERT = `
attribute vec2 aNdc;
varying vec2 vNdc;
void main() {
  vNdc = aNdc;
  gl_Position = vec4(aNdc, 0.999, 1.0);
}`;

const SKY_FRAG = `
precision mediump float;
varying vec2 vNdc;
uniform mat4 uInvViewProj;
uniform vec3 uEye;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uNight;

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

void main() {
  vec4 nearPoint = uInvViewProj * vec4(vNdc, -1.0, 1.0);
  vec4 farPoint = uInvViewProj * vec4(vNdc, 1.0, 1.0);
  vec3 ray = normalize(farPoint.xyz / farPoint.w - nearPoint.xyz / nearPoint.w);
  float height = clamp(ray.y, -1.0, 1.0);

  vec3 color = mix(uHorizon, uZenith, smoothstep(-0.02, 0.72, height));

  vec3 cell = floor(ray * 190.0);
  float sparkle = step(0.9962, hash13(cell));
  sparkle *= smoothstep(0.02, 0.3, height) * uNight;
  color += vec3(sparkle) * (0.55 + 0.45 * hash13(cell + 7.0));

  float sun = max(dot(ray, uSunDir), 0.0);
  color += uSunColor * pow(sun, 1600.0) * 2.6;
  color += uSunColor * pow(sun, 20.0) * 0.14;

  float moon = max(dot(ray, -uSunDir), 0.0);
  color += vec3(0.80, 0.85, 1.0) * pow(moon, 2200.0) * uNight * 2.4;
  color += vec3(0.42, 0.48, 0.7) * pow(moon, 60.0) * uNight * 0.16;

  gl_FragColor = vec4(color, 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error('shader failed:', gl.getShaderInfoLog(shader));
    throw new Error('shader compile failed');
  }
  return shader;
}

function program(gl, vert, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vert));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    console.error('link failed:', gl.getProgramInfoLog(p));
    throw new Error('program link failed');
  }
  return p;
}

export class Renderer {
  constructor(canvas, world) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
    if (!gl) throw new Error('This browser has no WebGL. Cube Pets needs it.');
    this.gl = gl;
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    this.solid = program(gl, SOLID_VERT, SOLID_FRAG);
    this.solidLoc = {
      pos: gl.getAttribLocation(this.solid, 'aPos'),
      color: gl.getAttribLocation(this.solid, 'aColor'),
      glow: gl.getAttribLocation(this.solid, 'aGlow'),
      viewProj: gl.getUniformLocation(this.solid, 'uViewProj'),
      eye: gl.getUniformLocation(this.solid, 'uEye'),
      fogColor: gl.getUniformLocation(this.solid, 'uFogColor'),
      fogNear: gl.getUniformLocation(this.solid, 'uFogNear'),
      fogFar: gl.getUniformLocation(this.solid, 'uFogFar'),
    };

    this.sky = program(gl, SKY_VERT, SKY_FRAG);
    this.skyLoc = {
      ndc: gl.getAttribLocation(this.sky, 'aNdc'),
      inv: gl.getUniformLocation(this.sky, 'uInvViewProj'),
      eye: gl.getUniformLocation(this.sky, 'uEye'),
      zenith: gl.getUniformLocation(this.sky, 'uZenith'),
      horizon: gl.getUniformLocation(this.sky, 'uHorizon'),
      sunDir: gl.getUniformLocation(this.sky, 'uSunDir'),
      sunColor: gl.getUniformLocation(this.sky, 'uSunColor'),
      night: gl.getUniformLocation(this.sky, 'uNight'),
    };

    this.skyBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
    this.skyVertexCount = 6;

    this.dynamicBuffer = gl.createBuffer();
    this.lineBuffer = gl.createBuffer();
    this.chunks = new Map();
    this.build(world);
  }

  build(world) {
    const gl = this.gl;
    for (const chunk of this.chunks.values()) gl.deleteBuffer(chunk.buffer);
    this.chunks = new Map();
    const count = Math.ceil(WORLD.sizeX / WORLD.chunk);
    for (let cx = 0; cx < count; cx++) {
      for (let cz = 0; cz < count; cz++) this.rebuildChunk(world, cx, cz);
    }
  }

  rebuildChunk(world, cx, cz) {
    const gl = this.gl;
    const key = `${cx},${cz}`;
    const old = this.chunks.get(key);
    if (old) {
      gl.deleteBuffer(old.buffer);
      this.chunks.delete(key);
    }
    const data = meshChunk(world, cx, cz);
    if (data.length === 0) return;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this.chunks.set(key, { buffer, vertices: data.length / 7 });
  }

  // After an edit, refresh the chunk it happened in and any neighbour it touches.
  rebuildAround(world, x, z) {
    const cx = Math.floor(x / WORLD.chunk);
    const cz = Math.floor(z / WORLD.chunk);
    this.rebuildChunk(world, cx, cz);
    const localX = x - cx * WORLD.chunk;
    const localZ = z - cz * WORLD.chunk;
    if (localX === 0) this.rebuildChunk(world, cx - 1, cz);
    if (localX === WORLD.chunk - 1) this.rebuildChunk(world, cx + 1, cz);
    if (localZ === 0) this.rebuildChunk(world, cx, cz - 1);
    if (localZ === WORLD.chunk - 1) this.rebuildChunk(world, cx, cz + 1);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    const width = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.gl.viewport(0, 0, width, height);
    return width / height;
  }

  bindSolid(vertices) {
    const gl = this.gl;
    const loc = this.solidLoc;
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.enableVertexAttribArray(loc.pos);
    gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(loc.color);
    gl.vertexAttribPointer(loc.color, 3, gl.FLOAT, false, 28, 12);
    gl.enableVertexAttribArray(loc.glow);
    gl.vertexAttribPointer(loc.glow, 1, gl.FLOAT, false, 28, 24);
  }

  render(scene) {
    const gl = this.gl;
    const aspect = this.resize();
    const viewProj = mat4.multiply(
      mat4.perspective(scene.fov ?? 1.22, aspect, 0.08, 240),
      scene.view,
    );
    gl.clearColor(scene.sky.horizon[0], scene.sky.horizon[1], scene.sky.horizon[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // sky
    gl.useProgram(this.sky);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    gl.enableVertexAttribArray(this.skyLoc.ndc);
    gl.vertexAttribPointer(this.skyLoc.ndc, 2, gl.FLOAT, false, 8, 0);
    gl.uniformMatrix4fv(this.skyLoc.inv, false, mat4.invert(viewProj));
    gl.uniform3fv(this.skyLoc.eye, scene.eye);
    gl.uniform3fv(this.skyLoc.zenith, scene.sky.zenith);
    gl.uniform3fv(this.skyLoc.horizon, scene.sky.horizon);
    gl.uniform3fv(this.skyLoc.sunDir, scene.sky.sunDir);
    gl.uniform3fv(this.skyLoc.sunColor, scene.sky.sunColor);
    gl.uniform1f(this.skyLoc.night, scene.sky.night);
    gl.drawArrays(gl.TRIANGLES, 0, this.skyVertexCount);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);

    // solid world
    gl.useProgram(this.solid);
    gl.uniformMatrix4fv(this.solidLoc.viewProj, false, viewProj);
    gl.uniform3fv(this.solidLoc.eye, scene.eye);
    gl.uniform3fv(this.solidLoc.fogColor, scene.fogColor);
    gl.uniform1f(this.solidLoc.fogNear, scene.fogNear ?? 30);
    gl.uniform1f(this.solidLoc.fogFar, scene.fogFar ?? 108);
    gl.enable(gl.CULL_FACE);

    for (const chunk of this.chunks.values()) {
      this.bindSolid(chunk.buffer);
      gl.drawArrays(gl.TRIANGLES, 0, chunk.vertices);
    }

    // moving things: pets, hearts, the hearth, dust
    const batches = Array.isArray(scene.dynamic) ? scene.dynamic : [scene.dynamic];
    for (const batch of batches) {
      if (!batch || batch.length === 0) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynamicBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, batch, gl.DYNAMIC_DRAW);
      this.bindSolid(this.dynamicBuffer);
      gl.drawArrays(gl.TRIANGLES, 0, batch.length / 7);
    }

    // the block outline
    if (scene.lines && scene.lines.length > 0) {
      gl.disable(gl.CULL_FACE);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, scene.lines, gl.DYNAMIC_DRAW);
      this.bindSolid(this.lineBuffer);
      gl.drawArrays(gl.LINES, 0, scene.lines.length / 7);
      gl.enable(gl.CULL_FACE);
    }
  }
}

export function skyForTime(t) {
  const angle = (t - 0.25) * Math.PI * 2;
  const sunDir = [Math.cos(angle) * 0.6, Math.sin(angle), Math.cos(angle) * 0.8];
  const len = Math.hypot(...sunDir) || 1;
  const dir = sunDir.map((v) => v / len);
  const daylight = Math.max(0, Math.min(1, (dir[1] + 0.18) / 0.55));
  const dusk = Math.max(0, 1 - Math.abs(dir[1]) / 0.35);
  const night = Math.max(0, Math.min(1, (0.1 - dir[1]) / 0.35));

  const mix3 = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  let zenith = mix3(SKY.nightTop, SKY.dayTop, daylight);
  let horizon = mix3(SKY.nightBottom, SKY.dayBottom, daylight);
  zenith = mix3(zenith, SKY.duskTop, dusk * 0.75);
  horizon = mix3(horizon, SKY.duskBottom, dusk * 0.8);

  const sunColor = mix3([1.0, 0.5, 0.35], [1.0, 0.9, 0.62], daylight);
  return {
    zenith,
    horizon,
    sunDir: dir,
    sunColor,
    night,
    daylight,
    dusk,
  };
}
