// The Milky Way behind an object inside it: the baked sky (two of them while one gives way to the
// next), toned like the Galaxy seen from outside, with its stars at full resolution. It stands back
// behind the object in focus.
precision highp float;

uniform sampler2D uSkyA;
uniform sampler2D uSkyB;
uniform vec3 uFillA;       // a sky still being made: up to this height (0..1) it holds one pass more;
uniform vec3 uFillB;       // what makes up for the passes missing below and above that
uniform vec2 uGain;        // exposure × presence of each
uniform float uPix;        // angle of one screen pixel (rad)
uniform vec4 uFocus;       // direction to the object in focus (disc frame), its angular radius (0: none)

varying vec3 vDir;

float h1(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float lu(vec3 c) { return dot(c, vec3(0.3, 0.5, 0.2)); }

vec3 stars(vec3 d, float cells, float steep, float L) {
  vec3 p = d * cells;
  vec3 q = floor(p);
  vec3 o = p - (q + 0.25 + 0.5 * vec3(h1(q + 1.3), h1(q + 5.9), h1(q + 8.1)));
  o -= d * dot(o, d);
  float r = length(o) / cells / uPix;
  float b = step(h1(q + 0.7), 0.05 + 1.1 * L) * pow(h1(q + 3.1), steep);
  return mix(vec3(1.0, 0.8, 0.58), vec3(0.7, 0.82, 1.0), h1(q + 9.7)) * b * exp(-r * r * 1.1);
}

void main() {
  vec3 d = normalize(vDir);
  vec2 uv = vec2(atan(d.y, d.x) / 6.2831853 + 0.5, asin(clamp(d.z, -1.0, 1.0)) / 3.1415927 + 0.5);
  vec3 c = vec3(0.0);
  if (uGain.x > 0.0) c += textureLod(uSkyA, uv, 0.0).rgb * uGain.x * (uv.y < uFillA.x ? uFillA.y : uFillA.z);
  if (uGain.y > 0.0) c += textureLod(uSkyB, uv, 0.0).rgb * uGain.y * (uv.y < uFillB.x ? uFillB.y : uFillB.z);
  // The bright bulge and the faint rim in one picture.
  c *= pow(max(lu(c), 1e-4) / 0.8, 0.55);
  c /= 1.0 + 0.5 * lu(c);
  c *= vec3(0.74, 0.95, 1.42);
  float l = lu(c);
  c = max(mix(vec3(l), c, 1.25), 0.0) * pow(max(l, 1e-4) / 0.4, 0.3) * 0.46;
  float S = clamp(l, 0.0, 1.0);
  // A telescope's narrow view shows fainter stars, as many to the picture as the wide one.
  float z = uPix < 0.0003 ? exp2(floor(log2(0.0008 / uPix))) : 1.0;
  vec3 st = stars(d, 150.0 * z, 9.0, S) * 2.2 + stars(d, 420.0 * z, 7.0, S) * 0.9 * (0.1 + S * 1.4) + stars(d, 1000.0 * z, 3.0, S) * 0.42 * S;
  if (uFocus.w > 0.0) {
    float sep = acos(clamp(dot(d, uFocus.xyz), -1.0, 1.0));
    float out1 = smoothstep(uFocus.w * 0.6, uFocus.w * 2.8, sep);
    c *= mix(0.26, 0.8, out1);
    st *= mix(0.45, 1.0, out1);
  }
  gl_FragColor = vec4(c + st * min(1.0, uGain.x + uGain.y), 1.0);
}
