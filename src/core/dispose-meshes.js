// Dispose resources owned by a removed scene subtree, not shared meshes.
// Sets prevent a material shared among costume pieces from being disposed twice.
export function disposeMeshRoots(roots, sharedGeometry = new Set()) {
  const geometries = new Set(), materials = new Set(), skeletons = new Set();
  for (const root of roots) {
    if (!root) continue;
    root.traverse(o => {
      if (o.geometry && !sharedGeometry.has(o.geometry)) geometries.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m) materials.add(m);
      if (o.skeleton) skeletons.add(o.skeleton);
    });
    root.removeFromParent();
  }
  for (const s of skeletons) s.dispose();
  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();
}
