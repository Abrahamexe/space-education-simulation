// Optical depth from any height to the top of the air (Bruneton & Neyret 2008).
in vec2 vUv;
layout(location = 0) out vec4 oA;
layout(location = 1) out vec4 oB;
void main() {
  float H = sqrt(uTop * (2.0 * uR + uTop));
  vec2 q = (gl_FragCoord.xy - 0.5) / vec2(255.0, 63.0);
  float rho = H * q.y;
  float h = rho * rho / (sqrt(rho * rho + uR * uR) + uR);
  float r = uR + h;
  float near = uTop - h, far = rho + H;
  float d = mix(near, far, q.x);
  float mu = d < 1e-5 ? 1.0 : clamp((H * H - rho * rho - d * d) / (2.0 * r * d), -1.0, 1.0);
  float way = wayUp(h, mu);
  vec4 a = vec4(0.0), b = vec4(0.0);
  const int N = 96;
  for (int i = 0; i < N; i++) {
    float s0 = float(i) / float(N), s1 = float(i + 1) / float(N);
    float t0 = way * s0 * s0, t1 = way * s1 * s1;
    Eight e = sunk(there(heightAt(h, mu, 0.5 * (t0 + t1))));
    a += e.a * (t1 - t0);
    b += e.b * (t1 - t0);
  }
  oA = min(a, vec4(6e4));
  oB = min(b, vec4(6e4));
}
