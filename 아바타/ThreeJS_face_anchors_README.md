# Three.js face attachment anchors

Load `Free Pack - Chibi Base Mesh (Rigged)_face_anchors.glb` with `GLTFLoader` and look up these exported nodes:

- `Eye_L`
- `Eye_R`
- `Nose`
- `Mouth`

All four nodes are children of the exported `Head` bone and therefore follow head animation. The model faces Blender world `-Y`. Each anchor also carries glTF `extras` fields: `attachment_role`, `target_bone`, `model_forward_axis`, and `intended_use`.

```js
loader.load('/Free Pack - Chibi Base Mesh (Rigged)_face_anchors.glb', (gltf) => {
  scene.add(gltf.scene);

  const eyeL = gltf.scene.getObjectByName('Eye_L');
  const eyeR = gltf.scene.getObjectByName('Eye_R');
  const nose = gltf.scene.getObjectByName('Nose');
  const mouth = gltf.scene.getObjectByName('Mouth');

  // Preserve an attachment's current world transform when parenting it.
  eyeL.attach(yourLeftEyeImageObject);
});
```

Because the source rig uses a `0.01` armature scale, the anchor nodes have compensating local scale values in the GLB. Use `Object3D.attach()` as shown, or set an attachment's world size after parenting, instead of assuming unit local scale.

See `face_anchor_validation.json` for exact Blender and GLB transforms, hierarchy checks, file hashes, and the reversible Head-follow test.
