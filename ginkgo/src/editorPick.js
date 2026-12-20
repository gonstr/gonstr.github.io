import * as T from 'three';

// Render only on box release. Each instance writes an index into a lookup
// table, so any visible part of a tree resolves to the same editable object.
export function visibleItems(renderer, scene, camera, owners, markers, box, land, selectTerrain) {
  const canvas = renderer.domElement;
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const x = Math.max(0, Math.floor(box.left)),
    y = Math.max(0, Math.floor(box.top));
  const width = Math.min(w, Math.ceil(box.left + box.width)) - x;
  const height = Math.min(h, Math.ceil(box.top + box.height)) - y;
  if (width < 1 || height < 1) return [];
  const target = new T.WebGLRenderTarget(width, height);
  const previous = renderer.getRenderTarget();
  const background = scene.background;
  const lookup = [null];
  const materials = new Map(),
    originals = new Map();
  const ids = new Map();
  for (const marker of markers) {
    const index = lookup.push(marker.userData.editorId) - 1;
    marker.traverse((node) => ids.set(node, index));
  }
  for (const [mesh, items] of owners) {
    ids.set(mesh, lookup.length);
    for (const id of items) lookup.push(id);
  }
  function material(index, instanced) {
    if (!materials.has(index)) {
      materials.set(
        index,
        new T.ShaderMaterial({
          uniforms: { first: { value: index } },
          side: T.DoubleSide,
          vertexShader: `
          uniform int first;
          flat varying int code;
          void main() {
            vec4 p = vec4(position, 1.);
            #ifdef USE_INSTANCING
              p = instanceMatrix * p;
            #endif
            code = first ${instanced ? '+ gl_InstanceID' : ''};
            gl_Position = projectionMatrix * modelViewMatrix * p;
          }`,
          fragmentShader: `
          flat varying int code;
          void main() {
            gl_FragColor = vec4(float(code & 255), float((code >> 8) & 255), float(code >> 16), 255.) / 255.;
          }`,
        })
      );
    }
    return materials.get(index);
  }
  // Elevation and outcrop edits share the terrain mesh. Encode its local
  // coordinates at 1/32 m resolution, reserving the high alpha bit for IDs.
  const ground = new T.ShaderMaterial({
    vertexShader: `
      varying vec2 localPoint;
      void main() {
        localPoint = vec2(position.x, -position.z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 localPoint;
      void main() {
        vec2 p = floor(localPoint * 32. + 16384.5);
        gl_FragColor = vec4(mod(p.x, 256.), floor(p.x / 256.), mod(p.y, 256.), floor(p.y / 256.)) / 255.;
      }`,
  });
  try {
    scene.background = new T.Color(0);
    scene.traverseVisible((node) => {
      if (!node.isMesh) return;
      originals.set(node, node.material);
      node.material = node === land ? ground : material(ids.get(node) || 0, owners.has(node));
    });
    camera.setViewOffset(w, h, x, y, width, height);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    const pixels = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
    const hits = new Map(),
      terrain = new Set();
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 128) {
        const x = (pixels[i] + pixels[i + 1] * 256 - 16384) / 32;
        const z = (pixels[i + 2] + pixels[i + 3] * 256 - 16384) / 32;
        selectTerrain(x, z, terrain);
        continue;
      }
      const id = lookup[pixels[i] + pixels[i + 1] * 256 + pixels[i + 2] * 65536];
      if (id) hits.set(id, (hits.get(id) || 0) + 1);
    }
    return [...hits.keys()].sort((a, b) => hits.get(b) - hits.get(a)).concat([...terrain]);
  } finally {
    camera.clearViewOffset();
    renderer.setRenderTarget(previous);
    scene.background = background;
    for (const [node, original] of originals) node.material = original;
    for (const m of materials.values()) m.dispose();
    ground.dispose();
    target.dispose();
  }
}
