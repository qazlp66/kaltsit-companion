# Character image assets

## Runtime action PNGs

`actions/` contains 12 transparent sprite fallbacks extracted from the three existing 2×2 action sheets. They may be used directly by the desktop renderer or for contact-sheet verification.

## Appearance variants

`variants/` preserves the two user-approved front/side/back sheets unchanged:

- `summer-lightweight-turnaround.png` — 夏日轻装形态
- `cheongsam-evening-turnaround.png` — 中式礼服形态

These sheets are design authorities and pre-rig references, not working Live2D costumes. Runtime switching still requires a layered PSD, hidden-area repainting, Cubism ArtMesh/deformers/parameters and exported model files.

`manifest.json` records dimensions, modes and SHA-256 hashes.
