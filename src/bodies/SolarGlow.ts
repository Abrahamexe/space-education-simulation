import { AdditiveBlending, Mesh, PlaneGeometry, ShaderMaterial } from 'three';


/**
 * The glow round the Sun that only a long exposure in the dark shows: the outer corona and the inner zodiacal light,
 * sunlight on dust. Brightness over distance after Koutchmy & Lamy 1985 (r^-2.25 along the ecliptic, r^-2.47 over the
 * poles), so that it is a flattened lens and not a ring. What stands before the Sun hides it.
 */
export class SolarGlow extends Mesh<PlaneGeometry, ShaderMaterial> {
  constructor() {
    super(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uGain: { value: 0 }, uSize: { value: 1 }, uSun: { value: 1 } },
        vertexShader: /* glsl */ `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          uniform float uSize;
          varying vec2 vP;
          void main() {
            // Faces the camera, its long axis along the ecliptic (the scene's plane).
            vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
            vec3 to = normalize(cameraPosition - c);
            vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), to));
            vec3 up = cross(to, side);
            vP = position.xy;
            gl_Position = projectionMatrix * viewMatrix * vec4(c + (side * position.x + up * position.y) * uSize, 1.0);
            #include <logdepthbuf_vertex>
          }`,
        fragmentShader: /* glsl */ `
          #include <common>
          #include <logdepthbuf_pars_fragment>
          uniform float uGain;
          uniform float uSize;
          uniform float uSun;
          varying vec2 vP;
          void main() {
            #include <logdepthbuf_fragment>
            // Distances in solar radii; 32 of them is where the picture is set to be brightest.
            vec2 p = vP * uSize / uSun;
            float r = max(length(p), 4.0);
            float lat = abs(p.y) / r;
            float k = mix(2.25, 2.47, lat);
            float flat_ = mix(1.0, 0.55, lat * lat);
            float edge = 1.0 - smoothstep(0.55, 1.0, length(vP));
            float v = uGain * flat_ * pow(32.0 / r, k) * edge * edge;
            // A hair of noise: so wide and soft a glow would show the steps of 8 bits.
            float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
            gl_FragColor = vec4(vec3(1.0, 0.955, 0.9) * v * (1.0 + (n - 0.5) * 0.06), 1.0);
          }`,
      }),
    );
    this.name = 'solar-glow';
    this.frustumCulled = false;
    this.renderOrder = 9;
    this.visible = false;
  }

  /** `gain`: the exposure; `sun`: the Sun's drawn radius, at the true scale; `au`: one astronomical unit there. */
  show(gain: number, sun: number, au: number): void {
    this.visible = gain > 0;
    const u = this.material.uniforms;
    u.uGain.value = gain;
    u.uSun.value = sun;
    // Half a radian to every side, seen from the Earth's distance.
    u.uSize.value = au * 0.5;
  }

}
