// The renderer: one WebGL context, three tiny shader programs, and everything drawn in a handful of
// calls. Terrain and sea are static buffers rebuilt only when a block changes; pets are the unit cube
// drawn once per pet with a scale and a colour.

import { SKY, WATER_ALPHA, WATER_COLOR } from './config.js';
import { cubeGeometry, TERRAIN_STRIDE, CUBE_STRIDE } from './mesher.js';
import { model, perspective, view } from './mat4.js';

const TERRAIN_VS = `
attribute vec3 aPos;
attribute vec3 aColor;
attribute float aShade;
uniform mat4 uProj;
uniform mat4 uView;
varying vec3 vColor;
varying float vShade;
varying float vFog;
void main() {
  vec4 seen = uView * vec4(aPos, 1.0);
  gl_Position = uProj * seen;
  vColor = aColor;
  vShade = aShade;
  vFog = clamp((-seen.z - 30.0) / 60.0, 0.0, 1.0);
}
`;

const TERRAIN_FS = `
precision mediump float;
uniform vec3 uSky;
varying vec3 vColor;
varying float vShade;
varying float vFog;
void main() {
  vec3 lit = vColor * vShade;
  gl_FragColor = vec4(mix(lit, uSky, vFog * 0.55), 1.0);
}
`;

const WATER_VS = `
attribute vec3 aPos;
attribute float aShade;
uniform mat4 uProj;
uniform mat4 uView;
varying float vShade;
void main() {
  gl_Position = uProj * uView * vec4(aPos, 1.0);
  vShade = aShade;
}
`;

const WATER_FS = `
precision mediump float;
uniform vec3 uColor;
uniform float uAlpha;
varying float vShade;
void main() {
  gl_FragColor = vec4(uColor * vShade, uAlpha);
}
`;

const PET_VS = `
attribute vec3 aPos;
attribute float aShade;
uniform mat4 uProj;
uniform mat4 uView;
uniform mat4 uModel;
varying float vShade;
void main() {
  gl_Position = uProj * uView * uModel * vec4(aPos, 1.0);
  vShade = aShade;
}
`;

const PET_FS = `
precision mediump float;
uniform vec3 uColor;
varying float vShade;
void main() {
  gl_FragColor = vec4(uColor * vShade, 1.0);
}
`;

/** Compiles one shader stage, throwing with the driver's log when it will not build. */
function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`shader: ${gl.getShaderInfoLog(shader)}`);
  }
  return shader;
}

/** Links a vertex and fragment shader into a program. */
function link(gl, vertexSource, fragmentSource) {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`program: ${gl.getProgramInfoLog(program)}`);
  }
  return program;
}

/** Finds a program's attribute and uniform locations once, by name. */
function locations(gl, program, attributes, uniforms) {
  const found = { attributes: {}, uniforms: {} };
  for (const name of attributes) found.attributes[name] = gl.getAttribLocation(program, name);
  for (const name of uniforms) found.uniforms[name] = gl.getUniformLocation(program, name);
  return found;
}

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, depth: true });
    if (!gl) throw new Error('this browser gives the game no WebGL context');
    this.gl = gl;
    this.canvas = canvas;
    this.proj = new Float32Array(16);
    this.viewMatrix = new Float32Array(16);
    this.modelMatrix = new Float32Array(16);

    // Locations are looked up once, at startup: a per-frame getAttribLocation string walk is pointless.
    this.terrainProgram = link(gl, TERRAIN_VS, TERRAIN_FS);
    this.terrainLoc = locations(gl, this.terrainProgram, ['aPos', 'aColor', 'aShade'], ['uProj', 'uView', 'uSky']);
    this.waterProgram = link(gl, WATER_VS, WATER_FS);
    this.waterLoc = locations(gl, this.waterProgram, ['aPos', 'aShade'], ['uProj', 'uView', 'uColor', 'uAlpha']);
    this.petProgram = link(gl, PET_VS, PET_FS);
    this.petLoc = locations(gl, this.petProgram, ['aPos', 'aShade'], ['uProj', 'uView', 'uModel', 'uColor']);
    this.handles = {
      terrain: this.attribHandles(this.terrainProgram, this.terrainLoc.attributes),
      water: this.attribHandles(this.waterProgram, this.waterLoc.attributes),
      pet: this.attribHandles(this.petProgram, this.petLoc.attributes),
    };

    this.terrainBuffer = gl.createBuffer();
    this.waterBuffer = gl.createBuffer();
    this.cubeBuffer = gl.createBuffer();
    this.terrainCount = 0;
    this.waterCount = 0;

    const cube = cubeGeometry();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, cube.vertices, gl.STATIC_DRAW);
    this.cubeCount = cube.count;
    this.cubeStrideBytes = CUBE_STRIDE * 4;
    this.terrainStrideBytes = TERRAIN_STRIDE * 4;

    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(SKY[0], SKY[1], SKY[2], 1);
  }

  /** Uploads a freshly built island mesh. */
  setTerrain(mesh) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.terrainBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.DYNAMIC_DRAW);
    this.terrainCount = mesh.count;
  }

  /** Uploads the sea surface. */
  setWater(mesh) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.waterBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    this.waterCount = mesh.count;
  }

  /** Matches the drawing buffer to the canvas' CSS size (at most 2x, for speed on big screens). */
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  /** Turns a program's attribute locations into plain numbers, once. */
  attribHandles(program, attributes) {
    const handles = {};
    for (const [name, location] of Object.entries(attributes)) {
      handles[name] = location >= 0 ? location : null;
    }
    return handles;
  }

  /** Points one attribute of the currently bound ARRAY_BUFFER at a slice of the vertex data. */
  attribute(location, size, strideBytes, offsetBytes) {
    if (location === null) return;
    const gl = this.gl;
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, strideBytes, offsetBytes);
  }

  /**
   * Draws one frame: sky, island, sea, then every pet. `camera` is
   * { position: [x, y, z], yaw, pitch, fov } and `pets` is the flock.
   */
  render(camera, pets) {
    const gl = this.gl;
    this.resize();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const aspect = this.canvas.width / this.canvas.height;
    perspective(this.proj, camera.fov, aspect, 0.08, 260);
    view(this.viewMatrix, camera.position, camera.yaw, camera.pitch);

    // The island.
    gl.useProgram(this.terrainProgram);
    gl.uniformMatrix4fv(this.terrainLoc.uniforms.uProj, false, this.proj);
    gl.uniformMatrix4fv(this.terrainLoc.uniforms.uView, false, this.viewMatrix);
    gl.uniform3f(this.terrainLoc.uniforms.uSky, SKY[0], SKY[1], SKY[2]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.terrainBuffer);
    this.attribute(this.handles.terrain.aPos, 3, this.terrainStrideBytes, 0);
    this.attribute(this.handles.terrain.aColor, 3, this.terrainStrideBytes, 12);
    this.attribute(this.handles.terrain.aShade, 1, this.terrainStrideBytes, 24);
    gl.drawArrays(gl.TRIANGLES, 0, this.terrainCount);

    // The sea, blended over whatever it covers.
    if (this.waterCount > 0) {
      gl.useProgram(this.waterProgram);
      gl.uniformMatrix4fv(this.waterLoc.uniforms.uProj, false, this.proj);
      gl.uniformMatrix4fv(this.waterLoc.uniforms.uView, false, this.viewMatrix);
      gl.uniform3f(this.waterLoc.uniforms.uColor, WATER_COLOR[0], WATER_COLOR[1], WATER_COLOR[2]);
      gl.uniform1f(this.waterLoc.uniforms.uAlpha, WATER_ALPHA);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.waterBuffer);
      this.attribute(this.handles.water.aPos, 3, CUBE_STRIDE * 4, 0);
      this.attribute(this.handles.water.aShade, 1, CUBE_STRIDE * 4, 12);
      gl.drawArrays(gl.TRIANGLES, 0, this.waterCount);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // The pets: one scaled cube each.
    if (pets.length > 0) {
      gl.useProgram(this.petProgram);
      gl.uniformMatrix4fv(this.petLoc.uniforms.uProj, false, this.proj);
      gl.uniformMatrix4fv(this.petLoc.uniforms.uView, false, this.viewMatrix);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cubeBuffer);
      this.attribute(this.handles.pet.aPos, 3, this.cubeStrideBytes, 0);
      this.attribute(this.handles.pet.aShade, 1, this.cubeStrideBytes, 12);
      for (const pet of pets) {
        model(this.modelMatrix, pet.x, pet.y, pet.z, pet.sx, pet.sy, pet.sx);
        gl.uniformMatrix4fv(this.petLoc.uniforms.uModel, false, this.modelMatrix);
        gl.uniform3f(this.petLoc.uniforms.uColor, pet.color[0], pet.color[1], pet.color[2]);
        gl.drawArrays(gl.TRIANGLES, 0, this.cubeCount);
      }
    }
  }
}
