// The air of a world at eight wavelengths, two vec4 at a time. Lengths in km; heights over the ground.
precision highp float;
uniform float uR;
uniform float uTop;
uniform vec4 uFade;      // scale heights of gas, haze and absorber; height of the ozone's middle (0: none)
uniform vec4 uRay[2];
uniform vec4 uExt[2];
uniform vec4 uSca[2];
uniform vec4 uAbs[2];
uniform vec4 uOzone[2];
uniform vec3 uGround;    // albedo of the ground, blue to red
const float PI = 3.141592653589793;

struct Eight { vec4 a; vec4 b; };

vec4 there(float h) {
  h = max(h, 0.0);
  return vec4(exp(-h / uFade.x), exp(-h / uFade.y), exp(-h / uFade.z), uFade.w > 0.0 ? max(0.0, 1.0 - abs(h - uFade.w) / 15.0) : 0.0);
}
Eight sunk(vec4 n) {
  return Eight(uRay[0] * n.x + uExt[0] * n.y + uAbs[0] * n.z + uOzone[0] * n.w, uRay[1] * n.x + uExt[1] * n.y + uAbs[1] * n.z + uOzone[1] * n.w);
}
/** Way to the top of the air from height h, up at cosine mu. */
float wayUp(float h, float mu) {
  float r = uR + h;
  return max(0.0, -r * mu + sqrt(max(0.0, r * r * mu * mu + (uTop - h) * (2.0 * uR + uTop + h))));
}
/** Way to the ground, or -1. */
float wayDown(float h, float mu) {
  float r = uR + h;
  float q = r * r * mu * mu - h * (2.0 * uR + h);
  if (mu >= 0.0 || q < 0.0) return -1.0;
  return max(0.0, h * (2.0 * uR + h) / (-r * mu + sqrt(q)));
}
float heightAt(float h, float mu, float t) {
  float r = uR + h;
  float r2 = sqrt(max(0.0, t * t + 2.0 * t * r * mu + r * r));
  return (t * t + 2.0 * t * r * mu + h * (2.0 * uR + h)) / (r2 + uR);
}
/** Cosine at which the ground's edge stands from height h. */
float edge(float h) { return -sqrt(max(0.0, h * (2.0 * uR + h))) / (uR + h); }
