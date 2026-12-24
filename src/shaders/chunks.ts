import { ShaderChunk } from 'three';
import noise from './common/noise.glsl?raw';
import value from './common/value.glsl?raw';
import planet from './common/planet.glsl?raw';
import kepler from './common/kepler.glsl?raw';

/**
 * Registers project-wide GLSL chunks with three.js so any ShaderMaterial (and
 * postprocessing Effect, which is one under the hood) can `#include` them.
 * Must run before the first material compiles.
 */
export function registerShaderChunks(): void {
  const chunks = ShaderChunk as Record<string, string>;
  // Three's logarithmic depth, log2(1 + w), has no steps left for a spacecraft metres across at the
  // true scale (w ≈ 1e-6): its near and far sides fall on one depth. With w in units 1e8 times
  // smaller every distance gets the same relative step, about 2 millionths.
  const K = 1e8;
  chunks.logdepthbuf_vertex = chunks.logdepthbuf_vertex.replace('1.0 + gl_Position.w', `1.0 + gl_Position.w * ${K.toFixed(1)}`);
  chunks.logdepthbuf_fragment = chunks.logdepthbuf_fragment.replace('log2( vFragDepth ) * logDepthBufFC * 0.5', `log2( vFragDepth ) / ( 2.0 / logDepthBufFC + ${Math.log2(K).toFixed(6)} )`);
  chunks['space_noise'] = noise;
  chunks['space_value'] = value;
  chunks['space_planet'] = planet;
  chunks['space_kepler'] = kepler;
}
