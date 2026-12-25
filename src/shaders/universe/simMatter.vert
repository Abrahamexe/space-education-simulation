// Cosmic-web time-lapse, matter (KIND 0 dark matter, 1 gas). No vertex buffers: every point's start q
// comes from its index (a low-discrepancy sequence), and moves by the Zel'dovich approximation,
// x = q + D·ψ(q), with ψ read from a 3-D texture. The stretch of the flow, |det(∂x/∂q)|, gives the
// density there exactly: each point is a small cloud as large as the volume its matter fills, so voids
// are smooth and empty while filaments draw thin and bright.

#include <common>
#include <logdepthbuf_pars_vertex>

precision highp sampler3D;

uniform sampler3D uPsi;
uniform float uD;
uniform float uScale;
uniform float uUnit;      // scene units per Mpc
uniform float uBrightness;
uniform float uEarly;
uniform float uKeen;     // 1: density as it is; more: its small early differences drawn larger
uniform float uSlab;     // only |z| < uSlab (0: all)
uniform float uBox;      // box side (Mpc)
uniform float uDepth;    // depth of the start points (Mpc): the slab and what flows into it
uniform float uSpacing;  // mean distance between points (Mpc)

varying vec3 vColor;
varying float vAlpha;

vec3 psi(vec3 q) { return texture(uPsi, q / uBox + 0.5).xyz; }

void cull() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 1.0;
  vColor = vec3(0.0);
  vAlpha = 0.0;
}

void main() {
  uint id = uint(gl_VertexID) + 1u;
  uvec3 h = uvec3(id * 3518319155u, id * 2882110345u, id * 2360945575u);
  // Shaken by up to a spacing: the bare sequence shows as a lattice in the voids.
  uvec3 n = h ^ (h >> 15u);
  n *= 2246822519u;
  n ^= n >> 13u;
  n *= 3266489917u;
  n ^= n >> 16u;
  vec3 q = (vec3(h >> 8u) / 16777216.0 - 0.5) * vec3(uBox, uBox, uDepth) + (vec3(n >> 8u) / 16777216.0 - 0.5) * 1.8 * uSpacing;

  vec4 t = texture(uPsi, q / uBox + 0.5);
  vec3 p = q + uD * t.xyz;
  // The box fades to a round field of view: no straight cut edges.
  float r = (uSlab > 0.0 ? length(p.xy) : length(p)) / (0.5 * uBox);
  float field = 1.0 - smoothstep(0.72, 1.0, r);
  if (uSlab > 0.0) field *= 1.0 - smoothstep(uSlab * 0.7, uSlab, abs(p.z));
  if (field < 0.004) { cull(); return; }

  float e = uBox / 128.0;
  vec3 a = vec3(1.0, 0.0, 0.0) + uD * (psi(q + vec3(e, 0.0, 0.0)) - t.xyz) / e;
  vec3 b = vec3(0.0, 1.0, 0.0) + uD * (psi(q + vec3(0.0, e, 0.0)) - t.xyz) / e;
  vec3 c = vec3(0.0, 0.0, 1.0) + uD * (psi(q + vec3(0.0, 0.0, e)) - t.xyz) / e;
  float det = dot(a, cross(b, c));
  float rho = 1.0 / max(abs(det), 0.02);
  // Matter that has crossed a caustic stays in the bound structure.
  if (det < 0.0) rho = max(rho, 5.0);

  float size = uSpacing * clamp(pow(rho, -0.3333), 0.3, 1.5);
  float gain = (uSpacing / size) * (uSpacing / size) * uSpacing;
  // Range compression: knots a hundred times the mean stay blue or orange instead of burning white.
  gain *= pow(max(rho, 1.0), -0.55);
#if KIND == 1
  // Gas: heated as it falls in. Cool and nearly dark in the web, glowing where it is shocked.
  float hot = smoothstep(1.3, 6.0, rho);
  vColor = mix(vec3(0.55, 0.16, 0.62), mix(vec3(1.0, 0.24, 0.42), vec3(1.0, 0.5, 0.2), smoothstep(0.45, 1.0, hot)), smoothstep(0.0, 0.5, hot));
  float weight = 0.05 * smoothstep(0.9, 1.6, rho) + 0.95 * hot;
  size *= 1.9;
  gain /= 3.6;
#else
  float shown = pow(rho, uKeen);
  float dense = smoothstep(0.8, 14.0, shown);
  vec3 web = mix(vec3(0.09, 0.17, 0.62), mix(vec3(0.2, 0.4, 1.0), vec3(0.42, 0.62, 1.0), smoothstep(0.35, 1.0, dense)), smoothstep(0.0, 0.35, dense));
  // Early on: the CMB-like seed pattern (blue below the mean, orange above).
  float s = t.w;
  vec3 seed = s < 0.0 ? mix(vec3(0.34, 0.42, 0.75), vec3(0.05, 0.14, 0.8), clamp(-s * 0.55, 0.0, 1.0))
                      : mix(vec3(0.75, 0.55, 0.42), vec3(1.0, 0.34, 0.06), clamp(s * 0.55, 0.0, 1.0));
  vColor = mix(web, seed, uEarly);
  float weight = mix(smoothstep(0.5, 2.6, shown), 0.55, uEarly);
  size *= mix(1.5, 2.2, uEarly);
  gain /= mix(1.0, 2.2, uEarly);
#endif
  vAlpha = uBrightness * weight * gain * field;
  if (vAlpha < 0.0015) { cull(); return; }

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float d = max(-mv.z / uUnit, 1e-3);
  float px = size * 1.6 * uScale / d;
  float drawn = clamp(px, 1.5, 48.0);
  vAlpha *= min((px * px) / (drawn * drawn), 1.0);
  // Right at the camera a cloud would fill the view.
  vAlpha *= smoothstep(4.0, 16.0, d);
  gl_PointSize = drawn;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
