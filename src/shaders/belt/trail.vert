// The arc of orbit a body has just come along: its place turned back about the Sun.
#include <common>
#include <logdepthbuf_pars_vertex>

uniform float uDt;
uniform float uArc;      // length, radians

attribute vec3 aCenter;
attribute vec3 aVelocity;
attribute float aSize;
attribute vec3 aColor;

varying vec3 vColor;

void main() {
  vec3 c = aCenter + aVelocity * uDt;
  float r = length(c);
  vec3 along = normalize(aVelocity - c * dot(aVelocity, c) / (r * r));
  float t = position.x;
  float a = t * uArc;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(c * cos(a) - along * r * sin(a), 1.0);
  #include <logdepthbuf_vertex>
  vColor = aColor * (1.0 - t) * (1.0 - t) * clamp(pow(aSize / 60.0, 0.5), 0.25, 1.6);
}
