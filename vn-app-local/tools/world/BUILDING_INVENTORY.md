# Open world building inventory

Coordinates and dimensions below use the persistent map cell grid (`CELL = 2 m`). Commercial plans reuse the existing lots and entrances. Residential plans remain inside their original reserved parcels.

| ID | Type | Grid position | Grid size | Entrance | Result |
| --- | --- | ---: | ---: | --- | --- |
| cafe-esquina | Cafe | (47, 5) | 8 × 8 | west | Rebuilt with dedicated storefront, counter, espresso equipment, seating and canopy |
| livraria-centro | Bookshop | (56, 5) | 7 × 8 | west | Rebuilt with bookcases, display table and reading nook |
| apartamentos-norte | Apartments | (70, 5) | 12 × 9 | west | Preserved in the existing apartment system |
| bistro-praca | Restaurant | (47, 21) | 8 × 8 | west | Rebuilt with dining room and commercial kitchen |
| farmacia-central | Pharmacy | (56, 21) | 7 × 8 | east | Rebuilt with dispensary, shelving and cold case |
| academia | Gym | (47, 37) | 8 × 9 | west | Rebuilt with mirrors, strength equipment and treadmills |
| restaurante-orla | Restaurant | (56, 37) | 7 × 9 | east | Rebuilt with a distinct finish and commercial kitchen |
| torre-jardins | Apartments | (70, 37) | 12 × 10 | west | Preserved in the existing apartment system |
| mercado-sul | Market | (47, 55) | 8 × 9 | west | Rebuilt with grocery aisles, produce and checkout |

## Residential parcels

| Parcel | World origin (m) | House plan |
| --- | ---: | --- |
| parcel-palmeiras-26 | (54, 8.5) | contemporary-pilot-01 (preserved) |
| parcel-bairro-27 | (54, 42) | traditional-veranda |
| parcel-geminada-05 | (10, 42) | suburban-courtyard |
| parcel-rua-azul | (10, 68) | urban-townhouse |
| parcel-jardim | (54, 68) | mediterranean-courtyard |
| parcel-varanda | (10, 106) | stone-cottage |
| parcel-colina | (54, 106) | minimalist-courtyard |

The residential builder uses each plan's wall segments and openings to produce walls, hinged doors, window modules and collision checks. The commercial builder uses independent type profiles and the existing GLB exterior door component. Shared Blender/GLB components and Poly Haven textures remain in the residential asset library.
