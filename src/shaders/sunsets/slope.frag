precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 oS;
layout(location = 1) out vec4 oM;
uniform sampler2D uHeight;
uniform vec3 uLow;
uniform vec3 uHigh;
uniform vec3 uSteep;
float at(vec2 uv) { return textureLod(uHeight, uv, 0.0).r * GD0 * exp(uv.y * GLOG); }
void main() {
  vec2 e = 1.0 / vec2(textureSize(uHeight, 0));
  float d = GD0 * exp(vUv.y * GLOG);
  float dr = (at(vUv + vec2(0.0, e.y)) - at(vUv - vec2(0.0, e.y))) / (d * (exp(e.y * GLOG) - exp(-e.y * GLOG)));
  float da = (at(vUv + vec2(e.x, 0.0)) - at(vUv - vec2(e.x, 0.0))) / (d * 2.0 * e.x * 6.283185307);
  oS = vec4(dr, da, 0.0, 1.0);
  float steep = length(vec2(dr, da)), h = at(vUv);
  float az = vUv.x * 6.283185307;
  vec2 p = d * vec2(sin(az), cos(az));
  float n = grain(p / 37.0).x * 0.5 + grain(p / 9.0).x * 0.3 + grain(p / 700.0).x * 0.6;
  vec3 c = mix(uLow, uHigh, smoothstep(20.0, 900.0, h + (n - 0.7) * 260.0));
  c = mix(c, uSteep, smoothstep(0.45, 1.0, steep + (n - 0.7) * 0.4));
  oM = vec4(c * (0.86 + 0.2 * n), 1.0);
}
