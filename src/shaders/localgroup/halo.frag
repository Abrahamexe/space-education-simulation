// NFW dark-matter column along each view ray (twin: src/localgroup/render/haloMath.ts).
// The ray is parametrised by l = b tan(phi) from its closest approach b to the centre, with phi
// uniform: the cusp and the r^-3 tail both stay smooth, so STEPS ~ 40 is enough.
// Additive; no smoothstep with equal edges, no pow of negative bases.

#ifndef STEPS
#define STEPS 40
#endif

uniform vec3 uCentre;
uniform float uR200;     // kpc
uniform float uRs;       // kpc
uniform float uAmp;      // rho_s * r_s / Sigma_ref
uniform float uGain;
uniform float uOpacity;
uniform vec3 uLens;      // centre x, y and radius in device pixels
uniform float uLensOn;
uniform float uLensBoost;
uniform vec3 uColor;
uniform vec3 uCore;

varying vec3 vWorld;

void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorld - ro);
  vec3 oc = uCentre - ro;
  float t0 = dot(oc, rd);
  vec3 p = ro + rd * t0;
  float b = max(length(p - uCentre), 1e-3 * uRs);
  float R2 = uR200 * uR200;
  float h2 = R2 - b * b;
  if (!(h2 > 0.0)) discard;
  float h = sqrt(h2);
  float lIn = max(t0 - h, 0.0) - t0;
  float lOut = h;
  if (!(lOut > lIn)) discard;
  float p0 = atan(lIn / b);
  float p1 = atan(lOut / b);
  float dphi = (p1 - p0) / float(STEPS);
  float col = 0.0;
  for (int i = 0; i < STEPS; i++) {
    float phi = p0 + (float(i) + 0.5) * dphi;
    float c = cos(phi);
    float sec = 1.0 / max(c, 1e-4);
    float x = b * sec / uRs;
    col += b / uRs * sec * sec / (x * (1.0 + x) * (1.0 + x));
  }
  col *= dphi * uAmp;

  // Faint virial shell where the ray grazes r200 (seen from outside).
  float outside = step(0.0, t0 - h);
  float w = 0.012 * uR200;
  float shell = outside * w / sqrt(max(h2, w * uR200)) * 0.35;

  float inLens = 0.0;
  if (uLensOn > 0.5) {
    float d = length(gl_FragCoord.xy - uLens.xy);
    inLens = 1.0 - smoothstep(uLens.z - 1.5, uLens.z + 1.5, d);
  }
  float k = uOpacity * mix(1.0, uLensBoost, inLens);
  float lc = log(1.0 + col);
  float I = uGain * pow(lc, 1.4) + shell;
  vec3 c = mix(uColor, uCore, clamp(log(1.0 + col) * 0.25, 0.0, 1.0));
  gl_FragColor = vec4(c * I * k, 1.0);
}
