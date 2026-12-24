import { ClampToEdgeWrapping, DataTexture, LinearFilter, Mesh, RedFormat, RepeatWrapping, ShaderMaterial, SphereGeometry, UnsignedByteType } from 'three';

/** Height of the map over the ground (Earth radii): over the clouds, under the lights. */
const HEIGHT = 1.0125;

/** The chance of polar lights (0–100, 360 × 181 from 90° S, 0° E) as a texture; longitude runs on past 360°. */
export function ovalTexture(chance: Uint8Array): DataTexture {
  const data = Uint8Array.from(chance, (v) => Math.round(v * 2.55));
  const t = new DataTexture(data as Uint8Array<ArrayBuffer>, 360, 181, RedFormat, UnsignedByteType);
  t.wrapS = RepeatWrapping;
  t.wrapT = ClampToEdgeWrapping;
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** NOAA's forecast laid over the globe, day side too: green where lights are possible, through yellow to red. */
export function ovalMesh(): Mesh<SphereGeometry, ShaderMaterial> {
  const m = new Mesh(
    new SphereGeometry(HEIGHT, 192, 96),
    new ShaderMaterial({
      vertexShader: `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uMap;
uniform float uOn;
varying vec3 vDir;
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vDir);
  float lon = atan(-n.z, n.x) / 6.283185307;
  float lat = asin(clamp(n.y, -1.0, 1.0)) / 3.141592654;
  float p = textureLod(uMap, vec2(lon + 0.5 / 360.0, (lat + 0.5) * 180.0 / 181.0 + 0.5 / 181.0), 0.0).r;
  float a = smoothstep(0.03, 0.12, p) * (0.3 + 0.45 * smoothstep(0.1, 0.8, p));
  vec3 c = mix(vec3(0.12, 0.85, 0.35), vec3(1.0, 0.82, 0.15), smoothstep(0.2, 0.5, p));
  c = mix(c, vec3(1.0, 0.2, 0.1), smoothstep(0.55, 0.9, p));
  // A line at 5 %: as far as the lights are worth looking for.
  float w = fwidth(p) * 1.2 + 1e-5;
  float edge = 1.0 - smoothstep(0.0, w, abs(p - 0.05));
  gl_FragColor = vec4(mix(c, vec3(0.75, 1.0, 0.82), edge * 0.7), max(a, edge * 0.7) * uOn);
  if (gl_FragColor.a < 0.004) discard;
}`,
      uniforms: { uMap: { value: null }, uOn: { value: 1 } },
      transparent: true,
      depthWrite: false,
    }),
  );
  m.name = 'aurora-map';
  m.renderOrder = 21;
  m.visible = false;
  return m;
}
