uniform sampler2D uDepthA;
uniform sampler2D uDepthB;
/** What is left of a star's light at height h, its middle at cosine mu, its half width w (rad): the ground covers it from below. */
Eight reach(float h, float mu, float w) {
  float e = edge(h);
  float x = clamp((mu - e) / max(w, 1e-5), -1.0, 1.0);
  float part = 0.5 + (x * sqrt(1.0 - x * x) + asin(x)) / PI;
  if (part <= 0.0) return Eight(vec4(0.0), vec4(0.0));
  // The middle of the part still up.
  mu = max(mu, e + w * 0.42 * (1.0 + min(x, 0.0)) * step(mu, e + w));
  float H = sqrt(uTop * (2.0 * uR + uTop));
  float rho = sqrt(max(0.0, h * (2.0 * uR + h)));
  float near = uTop - h, far = rho + H;
  vec2 uv = vec2((wayUp(h, mu) - near) / max(far - near, 1e-5), rho / H);
  vec2 size = vec2(textureSize(uDepthA, 0));
  uv = (uv * (size - 1.0) + 0.5) / size;
  return Eight(exp(-textureLod(uDepthA, uv, 0.0)) * part, exp(-textureLod(uDepthB, uv, 0.0)) * part);
}
