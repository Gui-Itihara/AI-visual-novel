export const AFFORDANCES = {
  cafe: [{ id: "eat", objectType: "cafe", needs: { hunger: 46, comfort: 5 }, duration: 42, animation: "idle", preference: "social" }],
  restaurant: [{ id: "eat", objectType: "restaurant", needs: { hunger: 52, comfort: 8 }, duration: 50, animation: "idle", preference: "social" }],
  bookshop: [{ id: "read", objectType: "bookshop", needs: { fun: 26, energy: -5 }, duration: 45, animation: "idle", preference: "creative" }],
  gym: [{ id: "exercise", objectType: "gym", needs: { fun: 18, energy: -12, comfort: -8 }, duration: 40, animation: "exercise", preference: "active" }],
  market: [{ id: "browse", objectType: "market", needs: { fun: 12, social: 5 }, duration: 30, animation: "idle", preference: "curious" }],
  park: [{ id: "relax", objectType: "park", needs: { comfort: 25, energy: 9, fun: 12 }, duration: 35, animation: "relax", preference: "solitude" }],
  street: [{ id: "stroll", objectType: "street", needs: { fun: 8, comfort: 3 }, duration: 24, animation: "idle", preference: "curious" }],
};
export const affordancesFor = (destination) => AFFORDANCES[destination.kind === "place" ? destination.buildingKind : destination.kind] || AFFORDANCES.street;
