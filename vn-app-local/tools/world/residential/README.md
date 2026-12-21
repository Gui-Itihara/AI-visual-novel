# Residential architecture library

The contemporary pilot is assembled at runtime from one room, wall and roof-volume description in `src/lib/residentialHouseCatalog.js`. That definition controls wall openings, split roof heights, door pivots, window placement, room extents, furniture clearances and the NPC navigation exclusion footprint.

## Blender source and GLB

- Editable source: `tools/world/residential/components.blend`
- Regeneration script: `tools/world/residential/build_component_library.py`
- Runtime library: `public/assets/world/residential/architecture-components.glb`
- Verification: `node tools/world/residential/validate-component-library.mjs`

The GLB contains separately named component roots. It is not a complete house. Door leaf roots are located at the hinge, door frames are independent fixed nodes, and each window module is a separate node. Geometry is modeled in Blender Z-up and exported to glTF Y-up; local X is the opening width and local Z in Three.js is wall depth. Dimensions are in meters and transforms are applied before export.

Current components: exterior and interior contemporary doors, fixed and wide contemporary windows, a straight stair, concrete column and beam, and a modular balcony railing. Doors have separate hinge-root leaves and frames; windows have independent frame and glass geometry. The Blender file organizes these under Doors, Windows, Stairs, Structure, and Exterior details collections.

## Runtime responsibilities

- `residentialHouseCatalog.js`: dimensions, room bounds, nine wall segments, real door/window apertures, roof datums, PBR assignments, furniture locations and collision footprints.
- `residentialHouseBuilder.js`: GLB and Poly Haven loading/cache, extruded walls with real cutouts, dimension-matched window modules, pivot doors, split parapet roofs, stone entry portal, timber screen, landscape, detailed millwork, lighting and collision queries.
- `Mapa.jsx`: loads the pilot into the existing world, toggles doors with F, applies collision to player movement and the third-person camera, and reveals the interior as the player crosses the front door.

Wall extrusions are generated from the same wall and opening data used by collision. A closed door blocks its opening; an open door clears the doorway. Window openings are real and sized to the clear frame dimensions in the Blender GLB; their glass remains blocked to the player. Four rooms (social space, bath, circulation and bedroom) use the same plan for route validation. The living room and kitchen remain connected in one open volume.

## Materials and licenses

The Blender-authored architectural components and Three.js architectural assemblies are original project geometry. The plaster, timber, masonry, floor maps and interior furniture use existing Poly Haven assets; Poly Haven publishes them under CC0. The source links and licence notes are in `tools/world/ATTRIBUTIONS.md`. No paid or unverified asset is used by the pilot.

## Checks

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --python tools/world/residential/build_component_library.py
node tools/world/residential/validate-component-library.mjs
node tools/world/residential/validate-house-plan.mjs
npm.cmd run build
```
