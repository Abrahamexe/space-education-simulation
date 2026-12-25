// Light scattered many times, as if evenly to all sides (Hillaire 2020).
in vec2 vUv;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
void main() {
  vec2 q = (gl_FragCoord.xy - 0.5) / 31.0;
  float m = q.x * 2.0 - 1.0;
  float muS = m * abs(m);
  float h = uTop * q.y * q.y;
  vec3 s = vec3(sqrt(max(0.0, 1.0 - muS * muS)), muS, 0.0);
  Eight L = Eight(vec4(0.0), vec4(0.0)), F = Eight(vec4(0.0), vec4(0.0));
  const int D = 48;
  const int N = 20;
  for (int k = 0; k < D; k++) {
    float z = 1.0 - (float(k) + 0.5) / float(D) * 2.0;
    float p = float(k) * 2.39996323;
    vec3 d = vec3(sqrt(1.0 - z * z) * cos(p), z, sqrt(1.0 - z * z) * sin(p));
    float down = wayDown(h, z);
    float way = down >= 0.0 ? down : wayUp(h, z);
    vec4 ta = vec4(1.0), tb = vec4(1.0);
    float r0 = uR + h;
    for (int i = 0; i < N; i++) {
      float s0 = float(i) / float(N), s1 = float(i + 1) / float(N);
      float t0 = way * s0 * s0, t1 = way * s1 * s1, t = 0.5 * (t0 + t1);
      float y = heightAt(h, z, t);
      vec4 n = there(y);
      Eight e = sunk(n);
      vec4 sa = uRay[0] * n.x + uSca[0] * n.y, sb = uRay[1] * n.x + uSca[1] * n.y;
      vec4 xa = exp(-e.a * (t1 - t0)), xb = exp(-e.b * (t1 - t0));
      vec4 wa = ta * sa * (1.0 - xa) / max(e.a, vec4(1e-12)), wb = tb * sb * (1.0 - xb) / max(e.b, vec4(1e-12));
      Eight star = reach(y, (r0 * muS + t * dot(d, s)) / (uR + y), 0.005);
      L.a += wa * star.a / (4.0 * PI);
      L.b += wb * star.b / (4.0 * PI);
      F.a += wa;
      F.b += wb;
      ta *= xa;
      tb *= xb;
    }
    if (down >= 0.0) {
      float mu = (r0 * muS + down * dot(d, s)) / uR;
      Eight star = reach(0.0, mu, 0.005);
      vec4 ga = mix(vec4(uGround.x), vec4(uGround.y), vec4(0.0, 0.33, 0.66, 1.0)), gb = mix(vec4(uGround.y), vec4(uGround.z), vec4(0.0, 0.33, 0.66, 1.0));
      L.a += ta * star.a * max(mu, 0.0) * ga / PI;
      L.b += tb * star.b * max(mu, 0.0) * gb / PI;
    }
  }
  oA = L.a / float(D) / (1.0 - min(F.a / float(D), vec4(0.985)));
  oB = L.b / float(D) / (1.0 - min(F.b / float(D), vec4(0.985)));
}
