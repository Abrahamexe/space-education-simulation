import { Object3D } from 'three';

const behind = new WeakSet<Object3D>();

/**
 * three works out the world matrix of every object in a scene each frame, hidden ones too: most of the
 * galaxy's ~2900 objects, and most of the frame's work outside drawing. Here a hidden child waits until it
 * is shown and then catches up. Asking a hidden object itself (updateMatrixWorld, getWorldPosition…)
 * works as before.
 */
Object3D.prototype.updateMatrixWorld = function (this: Object3D, force?: boolean): void {
  if (this.matrixAutoUpdate) this.updateMatrix();
  if (this.matrixWorldNeedsUpdate || force) {
    if (this.matrixWorldAutoUpdate) {
      if (this.parent === null) this.matrixWorld.copy(this.matrix);
      else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
    }
    this.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const { children } = this;
  for (let i = 0; i < children.length; i++) {
    const c = children[i];
    if (!c.visible) behind.add(c);
    else if (behind.delete(c)) c.updateMatrixWorld(true);
    else c.updateMatrixWorld(force);
  }
};
