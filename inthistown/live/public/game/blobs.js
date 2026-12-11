// Cheap soft BLOB SHADOWS: a dark round smudge on the ground under every character when real shadow maps are off
// (graphics.shadows false, the default). ONE InstancedMesh (one draw call) for all of them; matrices are rewritten
// in place every frame, nothing is allocated per frame. Subtle on purpose (opacity ~0.28).
import * as THREE from 'three';

function blobTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class BlobShadows {
  constructor(scene, { max = 64, enabled = true, opacity = 0.28 } = {}) {
    this.max = max;
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, opacity, depthWrite: false, fog: true });
    mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2;
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.name = 'blobShadows';
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3();
    this.setEnabled(enabled);
  }
  setEnabled(on) { this.enabled = !!on; this.mesh.visible = this.enabled; }
  _put(a, i) {
    if (!a || a.dead || a.gone || !a.ch || !a.ch.root || !a.ch.root.visible || !a.ch.root.parent) return i;
    if (i >= this.max) return i;
    const r = a.ch.root.position;
    const up = Math.max(0, (a.lift || 0) + (r.y || 0));
    if (up > 3) return i;                                     // flying off (launcher, catapult): no shadow
    const k = (a.scale || 1) * (a.boost || 1) * 0.95 * Math.max(0.35, 1 - up * 0.25);
    this.p.set(r.x, 0.015, r.z); this.s.set(k, 1, k * 0.8);
    this.m.compose(this.p, this.q, this.s);
    this.mesh.setMatrixAt(i, this.m);
    return i + 1;
  }
  /** per frame: one blob under each visible character (viewers, Gus, the builder) */
  update(game) {
    if (!this.enabled) { this.mesh.count = 0; return; }
    let i = 0;
    for (const a of game.actors.values()) i = this._put(a, i);
    const G = game.gifts;
    if (G) { i = this._put(G.guard, i); if (G.builder && G.builder !== G.guard) i = this._put(G.builder, i); }
    this.mesh.count = i;
    if (i) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
