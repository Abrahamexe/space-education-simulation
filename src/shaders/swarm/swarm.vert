// Satellites and debris round the Earth: each point's Kepler orbit is solved here, in Earth radii.
#include <common>
#include <logdepthbuf_pars_vertex>

uniform float uDt;      // days since the angles were brought up to date
uniform float uMu;      // GM, Earth radii^3 / day^2
uniform float uYear;    // the clock's year: later launches are not there yet
uniform float uOnly;    // one group alone, or -1
uniform float uFade;
uniform float uPx;      // point size, device px
uniform vec3 uSun;      // towards the Sun, the elements' axes
uniform vec3 uColors[8];
uniform float uChosen;  // index of the chosen one, or -1
uniform float uModel;   // 1: the chosen one is drawn as a model

// position: node, perigee, mean anomaly (rad)
attribute vec3 aOrbit;  // mean motion (rad/day), eccentricity, inclination
attribute float aGroup;
attribute float aYear;
attribute float aModel; // 1: a small model stands in its place

varying vec3 vColor;
varying float vAlpha;
varying float vRing;

void main() {
  float e = aOrbit.y;
  float M = position.z + aOrbit.x * uDt;
  float E = M + e * sin(M);
  for (int i = 0; i < 4; i++) E -= (E - e * sin(E) - M) / (1.0 - e * cos(E));
  float a = pow(uMu / (aOrbit.x * aOrbit.x), 1.0 / 3.0);
  vec2 q = a * vec2(cos(E) - e, sqrt(1.0 - e * e) * sin(E));
  float cw = cos(position.y), sw = sin(position.y);
  vec2 r = vec2(cw * q.x - sw * q.y, sw * q.x + cw * q.y);
  float cn = cos(position.x), sn = sin(position.x), ci = cos(aOrbit.z);
  vec3 p = vec3(cn * r.x - sn * ci * r.y, sn * r.x + cn * ci * r.y, sin(aOrbit.z) * r.y);

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>

  bool on = aModel < 0.5 && aYear <= uYear && (uOnly < 0.0 || abs(aGroup - uOnly) < 0.5) && uFade > 0.0;
  bool station = abs(aGroup - 4.0) < 0.5;
  // In the Earth's shadow they are dark: dimmed, not gone.
  float along = dot(p, uSun);
  float lit = along > 0.0 ? 1.0 : smoothstep(0.985, 1.005, length(p - uSun * along));
  vColor = uColors[int(aGroup + 0.5)] * mix(0.38, 1.0, lit);
  vAlpha = uFade * (station ? 1.0 : mix(0.6, 0.9, lit));
  vRing = abs(float(gl_VertexID) - uChosen) < 0.5 ? 1.0 : 0.0;
  if (vRing > 0.5) vAlpha = uFade * (1.0 - uModel);
  gl_PointSize = vRing > 0.5 ? uPx * 8.0 : on ? uPx * (station ? 2.6 : 1.0) : 0.0;
  if (!on && vRing < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
