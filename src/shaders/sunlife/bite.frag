// A world going under: it skims through the giant Sun's outer gas, leaves a hot wake along its way, and sinks. Laid over
// the Sun's face, additive. Drawn, and far wider and brighter than so small a body would really make it.
#include <common>
#include <logdepthbuf_pars_fragment>
#include <space_value>
uniform float uStart;  // where on its way it touched (rad)
uniform float uT;      // seconds since
uniform float uSweep;  // how far round it comes before it is gone (rad)
uniform float uSink;   // the seconds that takes
varying vec3 vObj;
varying vec3 vN;
varying vec3 vView;
void main() {
  #include <logdepthbuf_fragment>
  vec3 p = normalize(vObj);
  float a = mod(atan(-p.z, p.x) - uStart, 6.2831853);
  float rough = vFbm(p * 24.0, 1.0, 4) - 0.5;
  float lat = asin(clamp(p.y, -1.0, 1.0)) + rough * 0.05;
  float since = uT - a / uSweep * uSink;
  vec3 c = vec3(0.0);
  if (a < uSweep && since > 0.0) {
    float w = 0.011 + 0.017 * sqrt(since);
    float track = exp(-lat * lat / (w * w)) * exp(-since / 1.5);
    float arm = exp(-pow((abs(lat) - 0.055 * since) / (0.01 + 0.012 * since), 2.0)) * exp(-since / 1.0) * 0.55;
    c += mix(vec3(1.0, 0.34, 0.08), vec3(1.0, 0.86, 0.62), exp(-since * 1.4)) * (track * 2.6 + arm) * (0.7 + 1.2 * rough);
  }
  float at = uStart + uSweep * min(uT / uSink, 1.0);
  float ang = acos(clamp(dot(p, vec3(cos(at), 0.0, -sin(at))), -1.0, 1.0));
  float after = uT - uSink;
  if (after < 0.0) c += vec3(1.0, 0.92, 0.78) * (4.0 * exp(-ang * ang / 0.0006) + 0.8 * exp(-ang * ang / 0.008));
  else {
    // The last of it: a flash from below, and a ripple running out over the gas.
    float ring = 0.2 * pow(after, 0.75);
    c += vec3(1.0, 0.8, 0.5) * 2.6 * exp(-ang * ang / (0.006 + 0.03 * after)) * exp(-after / 0.8);
    c += vec3(1.0, 0.55, 0.22) * exp(-pow((ang - ring + rough * 0.05) / (0.018 + 0.016 * after), 2.0)) * exp(-after / 1.1) * 1.1;
  }
  float mu = clamp(dot(normalize(vN), normalize(-vView)), 0.0, 1.0);
  c *= smoothstep(0.0, 0.25, mu);
  if (!(max(c.r, max(c.g, c.b)) >= 0.002)) discard;
  gl_FragColor = vec4(c, 1.0);
}
