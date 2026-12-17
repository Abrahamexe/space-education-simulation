// A picture in space draped over one continuous relief (after NASA/STScI's Orion visualisations,
// which model the nebula's depth as terrain and lay the Hubble/Spitzer images over it): the
// surface's height is the depth model's front layer. Seen from near Earth's side the relief is
// scaled about the line of sight by its depth, so it projects exactly onto the photograph.
// Camera-relative (modelViewMatrix is built in double precision on the CPU).

#include <common>
#include <logdepthbuf_pars_vertex>

uniform sampler2D uDepth;   // r: front layer z (units of uZRange)
uniform float uZRange;      // object units
uniform float uZOff;        // the veil sits this far in front
uniform float uEye;         // camera distance along the line of sight (0: off-axis)
uniform vec2 uAnchor;       // local point on that line

varying vec2 vUv;
varying vec3 vView;
varying vec3 vNormalV;

void main() {
  vUv = uv;
  // The depth model is per pixel: averaged over a few texels, the surface has no spikes.
  vec2 t = vec2(3.0 / 512.0);
  float zr = 0.0;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++) zr += texture2D(uDepth, uv + vec2(float(i), float(j)) * t).r;
  float z = zr / 9.0 * uZRange + uZOff;
  vec3 p = position;
  if (uEye > 0.0) p.xy = uAnchor + (p.xy - uAnchor) * max(1.0 - z / uEye, 0.05);
  p.z += z;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vView = mv.xyz;
  vNormalV = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}
