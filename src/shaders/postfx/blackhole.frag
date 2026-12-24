// Black hole, ray-traced in Schwarzschild spacetime (units: Schwarzschild
// radius Rs = 1). Each pixel's photon is integrated backwards with the
// exact orbit equation for light, written as an acceleration
//   a = -(3/2) h^2 r / r^5   (h = |r x v|, conserved),
// so paths bend, wrap round the photon sphere (r = 1.5) or fall in (r < 1).
// The accretion disc is a volume of gas about the hole's y = 0 plane (its thickness grows outwards),
// integrated along each bent path: that is how the far side of the disc shows up arched
// over and under the shadow, as in the film Interstellar. Escaping paths
// look up the rendered scene (or the painted sky off-screen) in their final
// direction. Rays that never come near (impact parameter > uR0) get the
// weak-field deflection 2/b only.

precision highp sampler3D;

uniform float uActive;
uniform vec3 uCamPos;      // camera, hole frame (Rs)
uniform mat3 uCamRot;      // camera axes (right, up, back) in the hole frame
uniform float uTanHalf;
uniform float uR0;         // integration sphere radius (Rs)
uniform float uDiskOn;
uniform float uDiskIn;
uniform float uDiskOut;
uniform float uDiskGain;
uniform float uDoppler;    // 0 = film look, 1 = full relativistic beaming
uniform vec3 uDiskHot;
uniform vec3 uDiskWarm;
uniform float uDiskThick;  // half thickness / radius: 0.04 a hot thin disc, 0.4 a puffed-up thin flow
uniform float uDiskDens;   // 1: opaque in its middle, 0.1: light shines through
uniform float uDiskClump;  // 0 smooth .. 1 torn into threads
uniform sampler3D uN;      // tiling noise (galaxy/noise.ts)
uniform sampler3D uFil;
uniform float uTime;
uniform sampler2D uSky;
uniform float uSkyOn;
uniform float uSkyGain;
uniform mat3 uSkyMat;      // hole frame -> galactic
uniform float uLens;       // 1 = bent light, 0 = straight rays (no lensing)
uniform float uStep;       // step as a fraction of r (quality)
uniform float uOcclude;    // 1 = scene nearer than the hole hides it (depth test)
uniform float uHoleZ;      // the hole's view depth (scene units)

// Without lensing the hole is still drawn as it would look: a shadow of the
// true apparent size (2.6 Rs) rimmed by a thin bright photon ring and a soft
// halo, so it can be found against the stars.
#define SHADOW_R 2.6

#define MAX_STEPS 360

vec3 skyColor(vec3 d) {
  if (uSkyOn < 0.5) return vec3(0.0);
  vec3 g = uSkyMat * d;
  float l = atan(g.y, g.x);
  float b = asin(clamp(g.z, -1.0, 1.0));
  vec2 st = vec2(0.5 - l / (2.0 * PI), 0.5 - b / PI);
  return texture2D(uSky, st).rgb * uSkyGain;
}

// `rim`: how much of the picture's edge fades to the sky kept for rays that bend out of the picture.
vec3 background(vec3 d, float rim) {
  vec3 col = skyColor(d);
  vec3 dc = vec3(dot(uCamRot[0], d), dot(uCamRot[1], d), dot(uCamRot[2], d));
  float zf = max(-dc.z, 1e-4);
  vec2 ndc = vec2(dc.x / zf / (aspect * uTanHalf), dc.y / zf / uTanHalf);
  float m = max(abs(ndc.x), abs(ndc.y));
  if (dc.z < -1e-4 && m < 1.0) {
    vec3 scene = texture2D(inputBuffer, clamp(ndc * 0.5 + 0.5, 0.0, 1.0)).rgb;
    col = mix(col, scene, smoothstep(1.0, 1.0 - rim, m));
  }
  return col;
}

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

// Threads of gas drawn out along their orbits.
float threads(float r, float ang, float z, float seed) {
  vec2 cs = vec2(cos(ang), sin(ang));
  vec3 q = vec3(cs.x * 0.2, r * 0.13 + z * 0.05, cs.y * 0.2) + seed;
  vec3 w = texture(uN, q * 1.7).xyz - 0.5;
  q += w * 0.05;
  float a = texture(uFil, q * vec3(1.0, 2.2, 1.0)).x;
  float b = texture(uFil, q.zyx * vec3(2.3, 6.0, 2.3) + 0.37).x;
  return smoothstep(0.24, 0.62, a) * 0.55 + smoothstep(0.24, 0.66, b) * 0.45;
}

// Light given off (rgb) and absorbed (a), per unit length, by the gas at a point.
vec4 disc(vec3 p, vec3 v) {
  float r = length(p.xz);
  if (r < uDiskIn * 0.8 || r > uDiskOut) return vec4(0.0);
  float H = uDiskThick * r;
  float t = clamp((r - uDiskIn) / (uDiskOut - uDiskIn), 0.0, 1.0);
  // It thins to nothing at its rim.
  float z = p.y / (H * sqrt(1.02 - smoothstep(0.45, 1.0, t)));
  if (abs(z) > 2.6) return vec4(0.0);
  float ang = atan(p.z, p.x);
  // Keplerian shear: inner gas laps the outer. Two copies of the pattern, each wound up for a while and
  // then faded out for the other, so it never winds up into nothing.
  float omega = 2.4 * pow(r, -1.5);
  float P = uTime / 16.0;
  float f1 = fract(P);
  float f2 = fract(P + 0.5);
  float n = mix(
    threads(r, ang - omega * 16.0 * f1, z, floor(P) * 0.381),
    threads(r, ang - omega * 16.0 * f2, z, floor(P + 0.5) * 0.381 + 0.21),
    abs(f1 * 2.0 - 1.0));
  // Threads stand higher than the gas between them.
  float up = exp(-z * z * mix(2.6, 0.9, smoothstep(0.35, 0.8, n)));
  float torn = mix(1.0, 0.06 + 2.3 * n * n, uDiskClump);
  float dens = torn * up * smoothstep(uDiskIn * 0.8, uDiskIn * 1.12, r) * (1.0 - smoothstep(0.55, 1.0, t + (0.5 - n) * 0.35));
  if (dens <= 0.001) return vec4(0.0);
  vec3 cool = uDiskWarm * uDiskWarm * vec3(0.8, 0.5, 0.35);
  vec3 col = mix(uDiskHot, uDiskWarm, smoothstep(0.0, 0.45, t));
  col = mix(col, cool, smoothstep(0.4, 1.0, t));
  float bright = uDiskGain * pow(1.0 - t, 1.5) * (0.14 + 1.25 * n * n);
  // Orbital velocity (counter-clockwise seen from +y) and Doppler factor.
  vec3 vel = normalize(vec3(-p.z, 0.0, p.x));
  float beta = clamp(sqrt(0.5 / r), 0.0, 0.7);
  float gamma = inversesqrt(1.0 - beta * beta);
  float D = 1.0 / (gamma * (1.0 - beta * dot(vel, -normalize(v))));
  bright *= mix(1.0, pow(D, 3.0), uDoppler);
  col = mix(col, col * vec3(0.75, 0.9, 1.3), clamp((D - 1.0) * uDoppler, 0.0, 0.6));
  // Gravitational redshift dims the innermost gas.
  bright *= sqrt(max(1.0 - 1.0 / r, 0.0));
  return vec4(col * bright * dens, dens * uDiskDens * (1.0 - 0.75 * t)) / H;
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  if (uActive < 0.5) {
    outputColor = inputColor;
    return;
  }
  // A body in front of the hole hides it. The depth buffer is logarithmic:
  // d = log2(1 + w) / log2(far + 1), w = view depth.
  if (uOcclude > 0.5) {
    float raw = texture2D(depthBuffer, uv).r;
    if (raw < 1.0 && exp2(raw * log2(cameraFar + 1.0)) - 1.0 < uHoleZ) {
      outputColor = inputColor;
      return;
    }
  }
  vec3 rd = normalize(uCamRot * vec3((uv.x * 2.0 - 1.0) * aspect * uTanHalf, (uv.y * 2.0 - 1.0) * uTanHalf, -1.0));
  vec3 ro = uCamPos;
  vec3 p = ro;
  float rc = length(ro);
  if (rc > uR0) {
    float B = dot(ro, rd);
    float disc2 = B * B - (rc * rc - uR0 * uR0);
    if (disc2 < 0.0 || B > 0.0) {
      if (uLens < 0.5) {
        outputColor = inputColor;
        return;
      }
      // Far ray: weak-field bending towards the hole, angle 2/b.
      vec3 c = ro - rd * B;
      float b = max(length(c), 1e-3);
      vec3 bent = normalize(rd - c / b * (2.0 / b));
      // Hardly bent, a ray stays in the picture: no fade there.
      outputColor = vec4(background(bent, clamp(4.0 / (b * uTanHalf), 0.001, 0.15)), inputColor.a);
      return;
    }
    p = ro + rd * (-B - sqrt(disc2));
  }
  vec3 v = rd;
  vec3 hv = cross(p, v);
  float h2 = dot(hv, hv);
  vec4 acc = vec4(0.0);
  bool captured = false;
  float jit = 0.72 + 0.56 * ign(gl_FragCoord.xy);
  for (int i = 0; i < MAX_STEPS; i++) {
    float r = length(p);
    if (r < mix(SHADOW_R, 1.0, uLens)) {
      captured = true;
      break;
    }
    if (r > uR0 * 1.02 && dot(p, v) > 0.0) break;
    float dt = clamp(uStep * r * min(r / 1.5, 1.0), 0.012, 2.5);
    if (uDiskOn > 0.5) {
      float rr = length(p.xz);
      if (rr < uDiskOut + 2.0 && rr > uDiskIn * 0.6) {
        float H = uDiskThick * max(rr, uDiskIn);
        dt = min(dt, max(uStep * 5.5 * H, (abs(p.y) - 2.6 * H) * 0.7));
      }
    }
    dt *= jit;
    float r2 = r * r;
    vec3 a = (-1.5 * uLens * h2 / (r2 * r2 * r)) * p;
    vec3 vn = v + a * dt;
    vec3 pn = p + vn * dt;
    if (uDiskOn > 0.5) {
      vec4 d = disc(0.5 * (p + pn), vn);
      if (d.a > 0.0) {
        float ds = length(pn - p);
        float a = 1.0 - exp(-d.a * ds * 1.3);
        // Light from within a dense layer is dimmed by the layer itself.
        acc.rgb += (1.0 - acc.a) * d.rgb * ds * (d.a > 0.001 ? a / (d.a * ds * 1.3) : 1.0);
        acc.a += (1.0 - acc.a) * a;
        if (acc.a > 0.985) break;
      }
    }
    p = pn;
    v = vn;
  }
  vec3 bg = captured ? vec3(0.0) : uLens < 0.5 ? inputColor.rgb : background(normalize(v), clamp(2.0 * length(normalize(v) - rd) / uTanHalf, 0.001, 0.15));
  vec3 col = acc.rgb + (1.0 - acc.a) * bg;
  if (uLens < 0.5 && dot(ro, rd) < 0.0) {
    float b = length(cross(ro, rd));
    float x = b - SHADOW_R;
    float rim = exp(-x * x / 0.02) * 1.6 + (x > 0.0 ? 0.35 * exp(-x / 1.8) : 0.0);
    col += (1.0 - acc.a * 0.6) * rim * vec3(1.0, 0.62, 0.3);
  }
  outputColor = vec4(col, inputColor.a);
}
