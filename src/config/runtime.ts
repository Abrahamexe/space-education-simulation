/**
 * Mutable runtime switches set by the quality manager and read by systems
 * that cannot easily be reconfigured live (e.g. whether to stream 4K maps).
 */
export const runtime = {
  highResTextures: true,
  /** The 8K maps for the last stretch of an approach (strong GPUs only). */
  closeTextures: true,
};
