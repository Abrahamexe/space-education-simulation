// What every part of the picture shares: the eye's opening, the far air.
uniform sampler2D uMeter;
uniform sampler2D uSky;
uniform float uPre;
uniform vec3 uHazeRgb;       // extinction on the ground (1/km), red green blue
uniform vec3 uStarAt[2];
uniform float uWide[2];
uniform int uSuns;
uniform vec2 uPx;
float opened() { return exp2(texelFetch(uMeter, ivec2(3, 0), 0).r) / uPre; }
vec3 sunlight(int i) { return texelFetch(uMeter, ivec2(i, 0), 0).rgb; }
vec3 skylight() { return texelFetch(uMeter, ivec2(2, 0), 0).rgb; }
/** Through km of air, against the sky behind. */
vec3 through(vec3 c, float km) { return mix(textureLod(uSky, gl_FragCoord.xy * uPx, 0.0).rgb, c, exp(-uHazeRgb * km)); }
/** Bright light is held back as film does it, its colour kept. */
vec3 held(vec3 c) {
  float l = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-9);
  float k = l < 0.35 ? l : 0.35 + 0.42 * log(1.0 + (l - 0.35) / 0.42);
  return c * (k / l);
}
vec4 shown(vec3 c) { return vec4(held(max(c * opened(), vec3(0.0))), 1.0); }
