uniform sampler2D uManyA;
uniform sampler2D uManyB;
uniform sampler2D uPhase;    // two rows: the haze's phase function at the eight wavelengths
uniform int uSuns;
uniform vec3 uStarAt[2];
uniform float uWide[2];      // half widths (rad)
uniform vec3 uTint[16];       // red, green and blue of each wavelength, for each sun
mat4x3 tintA(int i) { return mat4x3(uTint[i * 8], uTint[i * 8 + 1], uTint[i * 8 + 2], uTint[i * 8 + 3]); }
mat4x3 tintB(int i) { return mat4x3(uTint[i * 8 + 4], uTint[i * 8 + 5], uTint[i * 8 + 6], uTint[i * 8 + 7]); }
uniform float uEye;          // height of the eye (km)
uniform float uPre;          // raised by night, so that half floats hold it
vec3 inside(vec3 c) {
  // Purer than a screen can show: a little of its own grey.
  float l = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0), m = min(c.r, min(c.g, c.b));
  return m >= 0.0 ? c : mix(vec3(l), c, l / max(l - m, 1e-12));
}
vec3 toEye(Eight e, int i) { return tintA(i) * e.a + tintB(i) * e.b; }
Eight phase(float c) {
  float u = sqrt(acos(clamp(c, -1.0, 1.0)) / PI);
  return Eight(textureLod(uPhase, vec2(u, 0.25), 0.0), textureLod(uPhase, vec2(u, 0.75), 0.0));
}
/** The sky in a direction (y up), or the air as far as `most`. */
vec3 skyAt(vec3 d, float most, int steps, float jitter) {
  float down = wayDown(uEye, d.y);
  float way = min(down >= 0.0 ? down : wayUp(uEye, d.y), most);
  float r0 = uR + uEye;
  vec3 sum = vec3(0.0);
  vec4 pr = vec4(0.0);
  Eight pd[2];
  float c0 = dot(d, uStarAt[0]);
  pd[0] = phase(c0);
  float c1 = dot(d, uStarAt[1]);
  pd[1] = pd[0];
  if (uSuns > 1) pd[1] = phase(c1);
  Eight L0 = Eight(vec4(0.0), vec4(0.0)), L1 = L0;
  vec4 ta = vec4(1.0), tb = vec4(1.0);
  float n1 = float(steps);
  for (int i = 0; i < steps; i++) {
    float s0 = float(i) / n1, s1 = float(i + 1) / n1;
    float t0 = way * s0 * s0, t1 = way * s1 * s1, t = mix(t0, t1, jitter);
    float y = heightAt(uEye, d.y, t);
    vec4 n = there(y);
    Eight e = sunk(n);
    vec4 xa = exp(-e.a * (t1 - t0)), xb = exp(-e.b * (t1 - t0));
    vec4 wa = ta * (1.0 - xa) / max(e.a, vec4(1e-12)), wb = tb * (1.0 - xb) / max(e.b, vec4(1e-12));
    vec4 ra = uRay[0] * n.x, rb = uRay[1] * n.x, ha = uSca[0] * n.y, hb = uSca[1] * n.y;
    for (int k = 0; k < uSuns; k++) {
      float c = k == 0 ? c0 : c1;
      float mu = (r0 * uStarAt[k].y + t * c) / (uR + y);
      Eight star = reach(y, mu, uWide[k]);
      float R = 3.0 / (16.0 * PI) * (1.0 + c * c);
      vec2 q = vec2(0.5 + 0.5 * sign(mu) * sqrt(abs(mu)), sqrt(clamp(y / uTop, 0.0, 1.0)));
      q = (q * 31.0 + 0.5) / 32.0;
      vec4 ma = textureLod(uManyA, q, 0.0), mb = textureLod(uManyB, q, 0.0);
      vec4 a = wa * (star.a * (ra * R + ha * pd[k].a) + ma * (ra + ha)), b = wb * (star.b * (rb * R + hb * pd[k].b) + mb * (rb + hb));
      if (k == 0) { L0.a += a; L0.b += b; } else { L1.a += a; L1.b += b; }
    }
    ta *= xa;
    tb *= xb;
  }
  sum = toEye(L0, 0);
  if (uSuns > 1) sum += toEye(L1, 1);
  return max(inside(sum), vec3(0.0)) * uPre;
}
