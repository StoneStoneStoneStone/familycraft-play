# Pet dog builder

`models/pet-dog.glb` is built from the Kenney Cube Pets dog (CC0, kenney.nl, `animal-dog.glb`), restyled and given new moves.

```bash
BAG=roll blender -b --factory-startup -P tools/pet/kdog.py -- <outdir> <path/to/animal-dog.glb> glb
```

- Modes: `still`, `clips` (PNG frames per move), `blend`, `glb`.
- Animations in the GLB: idle, walk, run, eat (Kenney's own), sit, nap, shake, hop, stick, roll (ours).
- Nodes shown only in one move, which the game must hide otherwise: `stick`, `twig` (stick), `bisc*` (eat), `lid*`, `shut*` (nap).
- The tail is not animated in the file: the game wags the node named `tail` around its up axis.
