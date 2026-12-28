const act = (id, needs, duration, animation, preference, extra = {}) => ({ id, needs, duration, animation, preference, ...extra });
// Duração em minutos de jogo. O primeiro item de cada lugar é o usado por pedidos do jogador.
export const AFFORDANCES = {
  cafe: [act("eat", { hunger: 46, comfort: 5 }, 42, "sit", "social"), act("social", { social: 24, comfort: 8 }, 40, "sit", "social")],
  restaurant: [act("eat", { hunger: 52, comfort: 8 }, 50, "sit", "social"), act("social", { social: 26, comfort: 6 }, 45, "sit", "social")],
  bookshop: [act("read", { fun: 26, comfort: 6, energy: -5 }, 45, "read", "creative")],
  gym: [act("exercise", { fun: 18, energy: -12, comfort: -8, hygiene: -14 }, 40, "exercise", "active"), act("shower", { hygiene: 45, comfort: 5 }, 25, "idle", "solitude")],
  market: [act("browse", { fun: 12, social: 5 }, 30, "idle", "curious"), act("snack", { hunger: 22 }, 20, "idle", "curious")],
  pharmacy: [act("browse", { fun: 4, hygiene: 6 }, 15, "idle", "curious")],
  park: [act("relax", { comfort: 25, energy: 9, fun: 12 }, 35, "sit", "solitude"), act("social", { social: 22, fun: 8 }, 35, "sit", "social")],
  home: [
    act("sleep", { energy: 75, comfort: 20 }, 240, "sleep", "solitude"),
    act("cook", { hunger: 55, fun: 4 }, 60, "idle", "creative"),
    act("shower", { hygiene: 60, comfort: 8 }, 30, "idle", "solitude"),
    act("rest", { energy: 18, comfort: 30 }, 60, "sit", "solitude"),
    act("watch_tv", { fun: 28, comfort: 14 }, 80, "sit", "solitude"),
    act("computer", { fun: 24, social: 8, energy: -4 }, 60, "sit", "curious"),
  ],
  window: [act("window_shop", { fun: 10 }, 12, "look", "curious")],
  view: [act("observe", { fun: 10, comfort: 8 }, 18, "look", "solitude")],
  explore: [act("explore", { fun: 14, comfort: 2 }, 8, "look", "curious"), act("wander", { fun: 9, comfort: 3 }, 1, "idle", "active")],
  street: [act("stroll", { fun: 8, comfort: 3 }, 24, "idle", "curious")],
};
export const ACTIVITY_LABELS = { eat: "comendo", social: "conversando", read: "lendo", exercise: "treinando", shower: "tomando banho", browse: "olhando as vitrines", snack: "lanchando", relax: "descansando no parque", sleep: "dormindo", cook: "cozinhando", rest: "descansando", watch_tv: "assistindo TV", computer: "usando o computador", stroll: "passeando", wander: "passeando sem pressa", explore: "explorando", window_shop: "olhando uma vitrine", observe: "observando a fonte", sit: "sentado", return_home: "voltando para casa" };
export const affordancesFor = (destination) => {
  const all = AFFORDANCES[destination.kind === "place" ? destination.buildingKind : destination.kind] || AFFORDANCES.street;
  // Um objeto específico (ex.: cama) pode oferecer só parte das ações do tipo.
  return destination.actions ? all.filter((a) => destination.actions.includes(a.id)) : all;
};
// Cada ponto de uso é reservado individualmente; casas não precisam de reserva.
export const reservationKey = (d) => (d.kind === "home" ? null : d.slotId || d.buildingId || `${d.kind}:${d.x},${d.z}`);
