// Two galaxy clusters colliding, drawn through the volume. The gas comes from a gas-dynamics
// calculation symmetric about the axis of the collision (scripts/bake-bullet.ts): x along the axis,
// R from it, time the third side of the texture. Along each ray the X-ray light (density squared)
// and its mean temperature are summed, then stretched like a telescope picture. The dark matter is
// the two halos of the same calculation; they also bend the far sky behind them.
precision highp sampler3D;

uniform sampler3D uGas;      // r: log10 density, g: log10 temperature
uniform sampler2D uSky;
uniform float uTime;         // 0..1 in the texture
uniform vec4 uGasBox;        // x0, width, R reach, -
uniform vec2 uRho;           // log10 range
uniform vec2 uKT;
uniform vec4 uHalo[2];       // x, scale radius, mass (1e14 Msun), r200
uniform vec3 uLight;         // gas, dark matter, lensing
uniform int uLook;
uniform mat4 uUnproject;
uniform vec3 uEye;
uniform float uSeed;
varying vec2 vNdc;

const int STEPS = 96;

float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}

// The deep-field tile over the faces of a cube (as universe/deepfield.frag, unturned copies).
vec3 sky(vec3 d) {
  vec3 a = abs(d);
  vec2 q; float face;
  if (a.x > a.y && a.x > a.z) { q = d.yz / a.x; face = d.x > 0.0 ? 0.0 : 1.0; }
  else if (a.y > a.z) { q = d.zx / a.y; face = d.y > 0.0 ? 2.0 : 3.0; }
  else { q = d.xy / a.z; face = d.z > 0.0 ? 4.0 : 5.0; }
  vec2 g = (atan(q) * 0.6366197 + 0.5) * 3.0;
  vec2 f = fract(g);
  if (hash(vec3(floor(g), face)) > 0.5) f = f.yx;
  float px = length(fwidth(d)) * 0.7;
  vec3 c = textureLod(uSky, f, clamp(log2(px * 3911.0), 0.0, 4.0)).rgb;
  return c / (1.0 + 2.0 * max(c.r, max(c.g, c.b)));
}

// Mass inside a cylinder of radius b through an NFW halo (units of its characteristic mass).
float cylinder(float x) {
  x = max(x, 1e-3);
  float f = x < 0.999 ? acosh(1.0 / x) / sqrt(1.0 - x * x) : x > 1.001 ? acos(1.0 / x) / sqrt(x * x - 1.0) : 1.0;
  return log(x * 0.5) + f;
}
// Its surface density at b.
float surface(float x) {
  x = max(x, 0.02);
  if (abs(x - 1.0) < 0.002) return 1.0 / 3.0;
  float f = x < 1.0 ? acosh(1.0 / x) / sqrt(1.0 - x * x) : acos(1.0 / x) / sqrt(x * x - 1.0);
  return (1.0 - f) / (x * x - 1.0);
}

vec3 ramp(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
  t = clamp(t, 0.0, 1.0) * 3.0;
  return t < 1.0 ? mix(a, b, t) : t < 2.0 ? mix(b, c, t - 1.0) : mix(c, d, t - 2.0);
}

void main() {
  vec4 far = uUnproject * vec4(vNdc, 1.0, 1.0);
  vec3 dir = normalize(far.xyz / far.w - uEye);

  // Dark matter, and the bending of what lies behind it.
  float dm = 0.0;
  vec3 bend = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    vec3 c = vec3(-uHalo[i].x, 0.0, 0.0) - uEye;
    float along = dot(c, dir);
    vec3 b = c - along * dir;
    float r = length(b), rs = uHalo[i].y;
    float unit = uHalo[i].z / (log(1.0 + uHalo[i].w / rs) - uHalo[i].w / (uHalo[i].w + rs));
    float edge = smoothstep(1.1, 0.35, r / uHalo[i].w) * smoothstep(-0.5, 0.5, along);
    dm += unit / (rs * rs) * surface(r / rs) * edge;
    bend += normalize(b + 1e-6) * unit * cylinder(r / rs) / (r + 0.03) * step(0.0, along);
  }
  vec3 back = sky(normalize(dir - bend * uLight.z * 0.0011)) * 0.55;

  // The gas: where the ray crosses its cylinder.
  float x0 = uGasBox.x, reach = uGasBox.z;
  float A = dot(dir.yz, dir.yz), B = dot(uEye.yz, dir.yz), C = dot(uEye.yz, uEye.yz) - reach * reach;
  float disc = B * B - A * C;
  float light = 0.0, heat = 0.0;
  if (disc > 0.0 && uLight.x > 0.0) {
    float s = sqrt(disc);
    float t0 = (-B - s) / A, t1 = (-B + s) / A;
    // Mirrored: the bullet travels to the right, as on the sky.
    float ta = (-x0 - uEye.x) / dir.x, tb = (-x0 - uGasBox.y - uEye.x) / dir.x;
    if (abs(dir.x) > 1e-5) { t0 = max(t0, min(ta, tb)); t1 = min(t1, max(ta, tb)); }
    t0 = max(t0, 0.0);
    if (t1 > t0) {
      float dt = (t1 - t0) / float(STEPS);
      float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * uSeed, vec2(0.06711056, 0.00583715))));
      for (int i = 0; i < STEPS; i++) {
        vec3 p = uEye + dir * (t0 + (float(i) + j) * dt);
        float R = length(p.yz);
        vec2 q = texture(uGas, vec3((-p.x - x0) / uGasBox.y, R / reach, uTime)).rg;
        float hot = clamp(q.g, 0.0, 1.0);
        // Fine structure the calculation is too coarse for (made up: said on the card).
        float n = noise(p * 7.0) * 0.6 + noise(p * 17.0) * 0.4;
        float rho = pow(10.0, mix(uRho.x, uRho.y, q.r)) * (0.8 + 0.4 * n);
        float fade = smoothstep(1.0, 0.5, R / reach) * smoothstep(0.0, 0.12, (-p.x - x0) / uGasBox.y) * smoothstep(1.0, 0.88, (-p.x - x0) / uGasBox.y);
        float e = rho * rho * dt * fade;
        // Shocked gas also shows by its heat, not only by its density.
        e *= 0.6 + 1.5 * smoothstep(0.55, 0.95, hot);
        light += e;
        heat += e * hot;
      }
      heat /= max(light, 1e-9);
    }
  }
  float gas = asinh(light * 150.0) / 4.4;
  float mass = asinh(dm * 0.05) * 0.36;

  vec3 col;
  float T = (heat - 0.42) / 0.5;
  if (uLook == 0) {
    // Telescope composite: X-rays pink, mass blue.
    vec3 g = mix(vec3(0.80, 0.05, 0.22), vec3(1.0, 0.45, 0.55), smoothstep(0.4, 1.1, gas));
    col = g * pow(gas, 1.9) * 0.95 * uLight.x + vec3(0.10, 0.27, 1.0) * mass * mass * 1.1 * uLight.y;
  } else if (uLook == 1) {
    // By temperature: cool gas blue-white, shocked gas red to white-hot.
    vec3 g = ramp(T, vec3(0.10, 0.42, 1.0), vec3(0.55, 0.14, 0.55), vec3(1.0, 0.24, 0.04), vec3(1.0, 0.70, 0.28));
    col = g * pow(gas, 1.9) * 1.0 * uLight.x + vec3(0.22, 0.20, 0.85) * mass * mass * 0.7 * uLight.y;
  } else {
    // Quiet: warm gas, the mass only as lines of equal weight.
    vec3 g = ramp(T, vec3(0.40, 0.17, 0.07), vec3(0.75, 0.30, 0.09), vec3(1.0, 0.50, 0.17), vec3(1.0, 0.80, 0.50));
    float k = mass * 9.0;
    float line = 1.0 - smoothstep(0.0, 1.4, abs(fract(k - 0.5) - 0.5) / max(fwidth(k), 1e-5));
    col = g * pow(gas, 2.1) * 0.95 * uLight.x + vec3(0.50, 0.70, 1.0) * line * 0.8 * smoothstep(0.2, 0.4, mass) * uLight.y;
  }
  gl_FragColor = vec4(back * (1.0 - 0.6 * clamp(gas, 0.0, 1.0)) + col, 1.0);
}
