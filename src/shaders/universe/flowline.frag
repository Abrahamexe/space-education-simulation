// Cinematic: a steady thread in the colour of the centre it runs to, light travelling down it; where
// lines join, the trunk is brighter and wider. Science: colour by speed, a static sawtooth per period.

#include <common>
#include <logdepthbuf_pars_fragment>

uniform float uTime;
uniform float uOpacity;
uniform float uScience;
uniform float uPeriod;

varying vec3 vColor;
varying vec4 vFlow;
varying float vAcross;
varying float vNear;
varying float vHome;

void main() {
  #include <logdepthbuf_fragment>
  float x = abs(vAcross);
  float ph = fract(vFlow.x / uPeriod - (1.0 - uScience) * uTime * 0.18);
  vec3 col = vColor;
  float a;
  if (uScience > 0.5 && vHome < 0.5) {
    float s = clamp((vFlow.y - 80.0) / 600.0, 0.0, 1.0);
    col = mix(vec3(0.35, 0.55, 1.0), vec3(1.0, 0.75, 0.35), s);
    a = (0.18 + 0.82 * ph * ph) * exp(-x * x * 1.6);
  } else {
    float c = vFlow.z;
    // Trunks carry dozens of lines that add up: each one is fainter there, so the web shows through.
    float body = 0.17 - 0.09 * c;
    float wide = c * 0.5;
    float w = 1.0;
    if (vHome > 0.5) { body = 0.62; wide = 0.5; w = 0.8; }
    a = body * (exp(-x * x * w) * 0.62 + wide * 0.3 * (exp(-x * x * 0.11) - 0.0045)) * (0.5 + 1.5 * pow(ph, 5.0));
  }
  a *= uOpacity * vFlow.w * vNear;
  if (!(a >= 0.002)) discard;
  gl_FragColor = vec4(col * a, 1.0);
}
