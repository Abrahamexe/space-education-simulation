// Flow lines as ribbons of constant screen width, coloured by the centre they run to (FlowField.ts).

#include <common>
#include <logdepthbuf_pars_vertex>

uniform vec2 uRes;        // drawing buffer, px
uniform float uPx;        // device px per CSS px
uniform float uPicked;    // the line under inspection, or -1

attribute vec3 aTangent;
attribute float aSide;
attribute vec3 aColor;
attribute vec4 aFlow;     // along (Mpc), speed (km/s), how many lines run together here (0..1), fade at the ends
attribute float aLine;

varying vec3 vColor;
varying vec4 vFlow;
varying float vAcross;    // CSS px from the line's middle
varying float vNear;
varying float vHome;

const float HALF_W = 7.0;

void main() {
  vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec4 b = projectionMatrix * modelViewMatrix * vec4(position + aTangent * 0.5, 1.0);
  vec2 d = (b.xy / max(b.w, 1e-4) - a.xy / max(a.w, 1e-4)) * uRes;
  float l = length(d);
  vec2 n = l > 1e-5 ? vec2(-d.y, d.x) / l : vec2(0.0, 1.0);
  gl_Position = a;
  gl_Position.xy += n * aSide * HALF_W * uPx * 2.0 / uRes * a.w;
  vAcross = aSide * HALF_W;
  vColor = aColor;
  vFlow = aFlow;
  vHome = step(aLine, -0.5);
  // Behind the camera or right on it: the ribbon would fold over the view.
  vNear = smoothstep(1.0, 6.0, -mv.z) * min(1.6, sqrt(300.0 / max(-mv.z, 60.0)));
  if (abs(aLine - uPicked) < 0.5 && uPicked > -0.5) vHome = 2.0;
  #include <logdepthbuf_vertex>
}
