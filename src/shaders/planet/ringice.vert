// The ring from inside: lumps of ice in a box that travels with the camera. Each lump has its place
// in a repeating cell, so they stay put while the camera moves through them; where the ring is thin
// (its own profile) there are fewer.

#include <common>
#include <logdepthbuf_pars_vertex>

uniform vec3 uCamLocal;
uniform float uCell;        // width of the box, planet radii
uniform float uThick;
uniform float uTime;
uniform sampler2D uRingMap;
uniform float uInner;
uniform float uOuter;

attribute vec4 aSeed;
attribute vec4 aSpin;

varying vec3 vNormalL;
varying vec3 vLocal;
varying vec3 vColor;
varying float vFade;

vec3 turn(vec3 v, vec3 k, float a) {
  float c = cos(a);
  float s = sin(a);
  return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
}

void main() {
  vec2 rel = (fract(aSeed.xz - uCamLocal.xz / uCell) - 0.5) * uCell;
  vec3 centre = vec3(uCamLocal.x + rel.x, (aSeed.y - 0.5) * uThick * (0.4 + aSpin.w), uCamLocal.z + rel.y);
  float r = length(centre.xz);
  float u = (r - uInner) / (uOuter - uInner);
  vec4 ring = u > 0.0 && u < 1.0 ? texture2D(uRingMap, vec2(u, 0.5)) : vec4(0.0);
  float d = length(vec3(rel, centre.y - uCamLocal.y).xzy);
  vFade = 1.0 - smoothstep(0.3, 0.48, d / uCell);
  // Many small, few large.
  float size = uCell * (0.0006 + 0.0075 * pow(aSeed.w, 9.0));
  if (fract(aSeed.w * 91.7) > ring.a * 1.1) size = 0.0;
  // Nothing in the camera's face.
  size *= smoothstep(1.5, 5.0, d / max(size, 1e-9));
  vec3 axis = normalize(aSpin.xyz - 0.5);
  float a = uTime * (0.1 + 0.5 * aSpin.w) + aSeed.x * 40.0;
  vec3 shape = vec3(1.0, 0.65 + 0.35 * aSpin.x, 0.7 + 0.3 * aSpin.y);
  vec3 p = centre + turn(position * shape, axis, a) * size;
  vNormalL = turn(normalize(normal / shape), axis, a);
  vLocal = p;
  vColor = mix(ring.rgb, vec3(1.0), 0.45) * (0.85 + 0.5 * aSpin.z);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  #include <logdepthbuf_vertex>
}
