// Dark-matter scenes: matter as a smooth field. Each particle adds the column density of a soft cloud
// a few particle spacings wide to a floating-point picture (fieldMap.frag then colours it).
attribute vec3 positionB;
attribute float rhoA;
attribute float rhoB;
attribute float tA;       // log10 T (gas), used when uTemp = 1
attribute float tB;
attribute float hA;       // local spacing (data units)
attribute float hB;

uniform float uMix;
uniform float uSmooth;    // cloud radius in spacings
uniform float uUnit;      // scene units per data unit
uniform float uWeight;
uniform float uScale;     // px per (world unit / depth)
uniform float uMaxPx;
uniform float uRhoRef;
uniform float uRhoMax;
uniform float uTemp;
uniform float uTone;
uniform float uNear;
uniform float uRes;       // this map's size relative to the fine one: 1, or a quarter for the wide clouds
uniform vec4 uChannel;    // which channel: dark matter, gas, (gas × tone), stars

varying vec4 vSum;

// Clouds this wide (px of the fine map) go to the small map, those in between to both, shared out.
const vec2 WIDE = vec2(28.0, 40.0);

void main() {
  vec4 mv = modelViewMatrix * vec4(mix(position, positionB, uMix), 1.0);
  float depth = max(-mv.z, 1e-3);
  float r = max(mix(hA, hB, uMix) * uSmooth, 1e-6);
  float toPx = 2.0 * uUnit * uScale / uRes / depth;
  float px = clamp(r * toPx, 3.0, uMaxPx);
  r = px / toPx;
  float w = uWeight / (r * r);
  if (uRhoRef > 0.0) w *= min(mix(rhoA, rhoB, uMix) / uRhoRef, uRhoMax);
  // A cloud right at the camera would fill the view.
  w *= smoothstep(uNear, 4.0 * uNear, depth);
  float tone = uTemp > 0.5 ? clamp((mix(tA, tB, uMix) - 4.0) / 2.0, 0.0, 1.0) : uTone;
  // Hot halo gas is thin; lifted so that it still shows beside the dense cool disc.
  if (uTemp > 0.5) w *= 1.0 + 14.0 * tone * tone;
  float wide = smoothstep(WIDE.x, WIDE.y, px);
  w *= uRes < 1.0 ? wide : 1.0 - wide;
  vSum = uChannel * w;
  vSum.b *= tone;
  gl_PointSize = px * uRes;
  gl_Position = w > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
}
