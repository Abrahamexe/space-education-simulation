// The gas the dying Sun has blown off, lit by its bare core: marched through a hollow, slightly waisted shell. Its size
// follows from the model's years and a speed measured in such nebulae; its shape and its threads are drawn.
#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_value>
uniform vec3 uEye;        // the camera, in radii of the shell, its own axes
uniform float uTime;
uniform float uLit;       // how far the core has made it glow
uniform float uFade;
varying vec3 vObj;

void main() {
  #include <logdepthbuf_fragment>
  vec3 d = normalize(vObj - uEye);
  const float R = 1.35;
  float b = dot(uEye, d);
  float disc = b * b - dot(uEye, uEye) + R * R;
  if (disc <= 0.0) discard;
  float s = sqrt(disc);
  float t0 = max(-b - s, 0.0);
  float t1 = -b + s;
  const int N = 44;
  float dt = (t1 - t0) / float(N);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 sum = vec3(0.0);
  float through = 1.0;
  for (int i = 0; i < N + vNone; i++) {
    vec3 p = uEye + d * (t0 + (float(i) + j) * dt);
    float r = length(p);
    vec3 n = p / max(r, 1e-4);
    // Wider towards the poles, dense round the waist.
    float pole = n.y * n.y;
    float edge = 0.78 + 0.34 * pole;
    float x = r / edge;
    if (x > 1.35) continue;
    vec3 w = vWarp(p * 1.9 + 3.0, 1.9, 3);
    float knots = vRidge(n * 3.4 + w * 1.6 + r * 0.6, 3.4, 5);
    float soft = vFbm(p * 3.0 + w * 2.0, 3.0, 4);
    float wall = exp(-pow((x - 0.86) / 0.13, 2.0)) * (0.10 + 2.6 * knots * knots * knots) * mix(1.35, 0.55, pole);
    float halo = exp(-pow((x - 1.12) / 0.16, 2.0)) * 0.16 * soft;
    float inner = smoothstep(1.0, 0.25, x) * (0.015 + 0.10 * soft * soft);
    // Doubly ionised oxygen shines blue-green within, hydrogen and nitrogen red at the rim.
    float ion = smoothstep(1.02, 0.7, x + (soft - 0.5) * 0.25);
    vec3 c = mix(vec3(1.0, 0.16, 0.10), vec3(0.05, 0.62, 0.55), ion) * (wall + inner) + vec3(0.75, 0.2, 0.22) * halo;
    // Before it is lit it only scatters the dying star's light, as brown dust.
    vec3 dust = vec3(0.34, 0.17, 0.08) * (wall + halo) * 0.35;
    sum += through * mix(dust, c, uLit) * dt * 1.05;
    through *= exp(-wall * dt * 0.8);
  }
  gl_FragColor = vec4(sum * uFade, mix(1.0, through, uFade));
}
