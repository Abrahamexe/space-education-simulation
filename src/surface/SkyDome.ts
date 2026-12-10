import { AdditiveBlending, BackSide, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { ATMO } from './atmosphere';
import { projUniforms, SKY_PROJECT } from './projection';

/**
 * The sky's own light, added over the stars, Sun, Moon and planets (the atmosphere sits in front of
 * them): single scattering of sunlight and moonlight, see atmosphere.ts. The scattering integrals
 * are smooth across the sky, so they run per vertex on a dense sphere; the phase functions (sharp
 * glow round the Sun) run per pixel. Night adds airglow and the site's light pollution.
 */

const f = (x: number) => x.toExponential(6);
const v3 = (a: readonly number[]) => `vec3(${a.map(f).join(', ')})`;

const COMMON = /* glsl */ `
const float RE = ${f(ATMO.earthR)};
const float RA = ${f(ATMO.topR)};
const float HR = ${f(ATMO.hR)};
const float HM = ${f(ATMO.hM)};
const vec3 BR = ${v3(ATMO.betaR)};
const float BM = ${f(ATMO.betaM)};
const vec3 BO = ${v3(ATMO.betaO)};
`;

const VERT = /* glsl */ `
${SKY_PROJECT}
${COMMON}
uniform vec3 uSun;
uniform vec3 uMoon;
uniform float uHeight;
varying vec3 vDir;
varying vec3 vRs;
varying vec3 vMs;
varying vec3 vRm;
varying vec3 vMm;

float ozone(float h) { return max(0.0, 1.0 - abs(h - 25000.0) / 15000.0); }

bool hitsEarth(vec3 p, vec3 d) {
  float b = dot(p, d);
  if (b > 0.0) return false;
  return b * b - (dot(p, p) - RE * RE) > 0.0;
}

vec3 depthToTop(vec3 p, vec3 d) {
  float b = dot(p, d);
  float c = dot(p, p) - RA * RA;
  float t = -b + sqrt(max(0.0, b * b - c));
  float ds = t / 6.0;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    float h = length(p + d * ((float(i) + 0.5) * ds)) - RE;
    acc += vec3(exp(-h / HR), exp(-h / HM), ozone(h)) * ds;
  }
  return acc;
}

void scatter(vec3 o, vec3 d, vec3 L, out vec3 R, out vec3 M) {
  R = vec3(0.0);
  M = vec3(0.0);
  float b = dot(o, d);
  float c = dot(o, o) - RA * RA;
  float tMax = -b + sqrt(max(0.0, b * b - c));
  float ds = tMax / 16.0;
  vec3 depth = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    vec3 p = o + d * ((float(i) + 0.5) * ds);
    float h = length(p) - RE;
    if (h < 0.0) break;
    vec3 dd = vec3(exp(-h / HR), exp(-h / HM), ozone(h)) * ds;
    depth += dd;
    if (hitsEarth(p, L)) continue;
    vec3 l = depthToTop(p, L);
    vec3 tau = BR * (depth.x + l.x) + BM * 1.11 * (depth.y + l.y) + BO * (depth.z + l.z);
    vec3 att = exp(-tau);
    R += att * dd.x;
    M += att * dd.y;
  }
}

void main() {
  vDir = normalize(position);
  vec3 o = vec3(0.0, RE + uHeight + 1.0, 0.0);
  scatter(o, vDir, uSun, vRs, vMs);
  scatter(o, vDir, uMoon, vRm, vMm);
  vec4 p = skyProject(modelViewMatrix * vec4(position, 1.0));
  gl_Position = p.xyww;
}
`;

const FRAG = /* glsl */ `
${COMMON}
uniform vec3 uSun;
uniform vec3 uMoon;
uniform float uSunE;
uniform float uMieK;
uniform float uMoonE;
uniform float uK;
uniform vec3 uNight;
uniform vec3 uGlow;
uniform float uNightK;
// Light domes of towns over the horizon: azimuths (rad) and strengths.
uniform vec3 uDomeAz;
uniform vec3 uDomeK;
varying vec3 vDir;
varying vec3 vRs;
varying vec3 vMs;
varying vec3 vRm;
varying vec3 vMm;

const float G = ${f(ATMO.mieG)};
float phaseR(float mu) { return 0.0596831 * (1.0 + mu * mu); }
float phaseM(float mu) {
  float g2 = G * G;
  return 0.1193662 * ((1.0 - g2) * (1.0 + mu * mu)) / ((2.0 + g2) * pow(max(1.0 + g2 - 2.0 * G * mu, 1e-4), 1.5));
}

void main() {
  vec3 d = normalize(vDir);
  float muS = dot(d, uSun);
  float muM = dot(d, uMoon);
  vec3 L = uSunE * (vRs * BR * phaseR(muS) + uMieK * vMs * BM * phaseM(muS))
         + uMoonE * (vRm * BR * phaseR(muM) + vMm * BM * phaseM(muM));
  // Airglow and light pollution: brighter and warmer towards the horizon (longer path through lit air).
  float up = max(d.y, 0.0);
  float horizon = exp(-up * 7.0);
  vec3 night = (uNight + uGlow * horizon) * uNightK;
  float az = atan(d.x, -d.z);
  float domes = 0.0;
  for (int i = 0; i < 3; i++) {
    float da = abs(mod(az - uDomeAz[i] + 3.14159265, 6.2831853) - 3.14159265);
    domes += uDomeK[i] * exp(-da * da / (2.0 * 0.42 * 0.42));
  }
  night += vec3(1.0, 0.62, 0.32) * domes * exp(-up * 9.0) * uNightK;
  gl_FragColor = vec4(L * uK + night, 1.0);
}
`;

export class SkyDome {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;

  constructor() {
    const mat = new ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
          ...projUniforms,
        uSun: { value: new Vector3(0, 1, 0) },
        uMoon: { value: new Vector3(0, -1, 0) },
        uHeight: { value: 0 },
        uSunE: { value: 20 },
        uMieK: { value: 1 },
        uMoonE: { value: 0 },
        uK: { value: 1 },
        uNight: { value: new Vector3() },
        uGlow: { value: new Vector3() },
        uNightK: { value: 1 },
        uDomeAz: { value: new Vector3() },
        uDomeK: { value: new Vector3() },
      },
      side: BackSide,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: AdditiveBlending,
    });
    this.mesh = new Mesh(new SphereGeometry(50, 160, 96), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 50;
  }

  get uniforms() {
    return this.mesh.material.uniforms;
  }
}
