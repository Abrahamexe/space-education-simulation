#include <common>
#include <logdepthbuf_pars_fragment>

uniform float uCrisp;  // 0 soft glow, 1 hard dot

varying vec3 vColor;
varying float vAlpha;

#ifdef SHAPES
uniform float uEarly;       // gain on the ellipticals
uniform sampler2D uShapes;  // five spirals side by side
varying vec3 vE1;
varying vec3 vE2;
varying vec3 vAxis;
varying float vPic;
varying float vPx;
varying float vForm;
varying float vFormAlpha;
#endif

void main() {
  #include <logdepthbuf_fragment>
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c) * 4.0;
#ifdef SHAPES
  if (vForm > 0.001) {
    vec2 s = vec2(c.x, -c.y) * 2.0;
    vec3 g = vec3(0.0);
    if (vPic < 0.0) {
      // An ellipsoid: its outline is as flat as the side turned to us. de Vaucouleurs' law, cut off softly.
      float k = -vPic;
      vec2 a = vAxis.xy / max(length(vAxis.xy), 1e-4);
      float flat_ = sqrt(k * k + (1.0 - k * k) * vAxis.z * vAxis.z);
      float r = length(vec2(dot(s, vec2(-a.y, a.x)), dot(s, a) / flat_));
      g = vec3(1.0, 0.8, 0.56) * exp(-5.2 * (pow(r * 1.6 / 0.22 + 0.02, 0.33) - 0.32)) * 0.6 * uEarly * max(0.0, 1.0 - r);
    } else {
      // A disc with some thickness: the line of sight crosses it at five heights.
      float nz = (vAxis.z < 0.0 ? -1.0 : 1.0) * max(abs(vAxis.z), 0.09);
      float lod = max(log2(float(textureSize(uShapes, 0).y) / vPx), 0.0);
      for (int i = -2; i <= 2; i++) {
        float h = float(i) * 0.022;
        vec3 p = vec3(s, (h - dot(vAxis.xy, s)) / nz);
        vec2 q = vec2(dot(p, vE1), dot(p, vE2));
        if (dot(q, q) >= 1.0) continue;
        vec2 uv = clamp(q * 0.5 + 0.5, 0.01, 0.99);
        g += textureLod(uShapes, vec2((uv.x + vPic) / 5.0, uv.y), lod).rgb * (i == 0 ? 0.34 : abs(i) == 1 ? 0.22 : 0.11);
      }
      g *= 1.15 * mix(1.35, 1.0, abs(vAxis.z));
      // The bulge stands out of the disc: a ball, seen the same from every side.
      g += vec3(1.0, 0.82, 0.6) * exp(-dot(s, s) * 90.0) * 0.4 * (1.0 - abs(vAxis.z));
    }
    g *= vFormAlpha * vForm;
    if (!(max(g.r, max(g.g, g.b)) >= 0.0015)) discard;
    gl_FragColor = vec4(g, 1.0);
    return;
  }
#endif
  float soft = max(exp(-r2 * 3.0) - 0.0498, 0.0) / 0.9502;
  float hard = 1.0 - smoothstep(0.55, 1.0, r2);
  float a = vAlpha * mix(soft, hard, uCrisp) * step(r2, 1.0);
  if (isnan(a) || !(a >= 0.002)) discard;
  gl_FragColor = vec4(vColor * a, 1.0);
}
