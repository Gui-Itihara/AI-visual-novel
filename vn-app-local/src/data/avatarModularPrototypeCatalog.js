export const MODULAR_PROTOTYPE_MODEL = "/models/avatar-prototype/human-modular-prototype.glb";

export const MODULAR_PROTOTYPE_COMPATIBILITY = {
  profileId: "makehuman.hm08.game_engine.53.v1",
  basemesh: "MakeHuman hm08",
  skeleton: "MPFB game_engine",
  jointCount: 53,
};

export const MODULAR_PROTOTYPE_CATEGORIES = [
  {
    id: "top",
    label: "Parte superior",
    items: [
      { id: "polo", label: "Polo", node: "part__top__polo", source: "namuhekam_male_polo_shirt", license: "CC0", profile: MODULAR_PROTOTYPE_COMPATIBILITY.profileId },
      { id: "tshirt", label: "Camiseta", node: "part__top__tshirt", source: "toigo_basic_tucked_t-shirt", license: "CC0", profile: MODULAR_PROTOTYPE_COMPATIBILITY.profileId },
    ],
  },
  {
    id: "pants",
    label: "Calças",
    items: [
      { id: "harem", label: "Calça ampla", node: "part__pants__harem", source: "toigo_harem_pants", license: "CC0", profile: MODULAR_PROTOTYPE_COMPATIBILITY.profileId },
      { id: "wool", label: "Calça de lã", node: "part__pants__wool", source: "toigo_wool_pants", license: "CC0", profile: MODULAR_PROTOTYPE_COMPATIBILITY.profileId },
    ],
  },
  {
    id: "shoes",
    label: "Calçados",
    items: [
      { id: "sneakers", label: "Tênis", node: "part__shoes__sneakers", source: "MakeHuman system shoes06", license: "CC0", profile: MODULAR_PROTOTYPE_COMPATIBILITY.profileId },
      { id: "boots", label: "Botas", node: "part__shoes__boots", source: "MakeHuman system shoes02", license: "CC0", profile: MODULAR_PROTOTYPE_COMPATIBILITY.profileId },
    ],
  },
  {
    id: "hair",
    label: "Cabelos",
    items: [
      { id: "short", label: "Curto", node: "part__hair__short", source: "MakeHuman system short03", license: "CC0", profile: MODULAR_PROTOTYPE_COMPATIBILITY.profileId },
      { id: "afro", label: "Afro", node: "part__hair__afro", source: "MakeHuman system afro01", license: "CC0", profile: MODULAR_PROTOTYPE_COMPATIBILITY.profileId },
    ],
  },
  {
    id: "beard",
    label: "Barbas",
    items: [
      { id: "scruffy", label: "Barba rala", node: "part__beard__scruffy", source: "WDG scruffy beard · Bodyparts 05", license: "CC0", profile: MODULAR_PROTOTYPE_COMPATIBILITY.profileId },
      { id: "viking", label: "Barba cheia", node: "part__beard__viking", source: "RehmanPolanski beard viking · Bodyparts 05", license: "CC0", profile: MODULAR_PROTOTYPE_COMPATIBILITY.profileId },
    ],
  },
];

export const MODULAR_PROTOTYPE_DEFAULTS = {
  top: "polo",
  pants: "harem",
  shoes: "sneakers",
  hair: "afro",
  beard: "viking",
};
