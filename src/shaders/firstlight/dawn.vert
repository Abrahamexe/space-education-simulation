// The first stars, and the bubbles of torn-apart gas their light blows (KIND 0, 1): both ride with the matter field's
// galaxies (universe/simGalaxies.vert), and begin before them, the densest places first.
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uD;
uniform float uA;
uniform float uScale;
uniform float uBox;
uniform float uTime;
attribute vec3 aPsi;
attribute float aRank;
attribute float aForm;
attribute float aLum;
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  vec3 p = position + uD * aPsi;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float d = max(-mv.z, 1e-3);
  float id = float(gl_VertexID);
  float k = hash(id + 0.7);
  vSeed = k;
  float field = 1.0 - smoothstep(0.72, 1.0, length(p) / (0.5 * uBox));
  float born = 0.034 + 0.078 * pow(aRank, 0.62) * (0.85 + 0.3 * hash(id + 3.1));
#if KIND == 0
  // Short lives: each spot flares, fades and is lit again by the next.
  float life = fract(uTime * (0.16 + 0.2 * k) + k * 7.0);
  // Later it is a whole young galaxy, and shines on evenly until the time-lapse's own takes its place.
  float beat = mix(smoothstep(0.0, 0.05, life) * exp(-life * 2.4), 0.3, smoothstep(0.09, 0.16, uA));
  float on = smoothstep(born, born * 1.12, uA) * (1.0 - smoothstep(aForm, aForm * 1.35, uA));
  vColor = mix(vec3(0.62, 0.76, 1.0), vec3(1.0, 0.95, 0.9), hash(id + 9.0) * 0.6);
  vAlpha = on * field * (0.35 + 1.9 * beat) * (0.5 + aLum) * smoothstep(3.0, 12.0, d);
  gl_PointSize = clamp((0.9 + 1.4 * beat) * uScale / d, 3.0, 34.0);
#else
  // One in several: they overlap long before all are drawn.
  float pick = step(k, 0.09);
  float grow = clamp((uA - born * 1.15) / (0.15 - born * 1.15), 0.0, 1.0);
  float r = 21.0 * pow(grow, 1.1) * (0.6 + 0.8 * hash(id + 5.0));
  vColor = mix(vec3(0.42, 0.34, 1.0), vec3(0.95, 0.32, 0.62), hash(id + 2.0));
  float gone = 1.0 - smoothstep(0.135, 0.175, uA);
  float px = 2.0 * r * uScale / d;
  vAlpha = pick * field * smoothstep(0.0, 0.08, grow) * gone * smoothstep(1.2 * r, 2.4 * r + 2.0, d);
  gl_PointSize = min(px, 620.0);
#endif
  gl_Position = vAlpha > 0.003 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
  #include <logdepthbuf_vertex>
}
