import type { GameConfig, Player, SpecialRole } from "./types";

/** Poids d'un joueur déjà intrus la partie d'avant : réduit, jamais nul. */
const REPEAT_WEIGHT = 0.35;

export const roleKey = (name: string) => name.trim().toLowerCase();

function drawIndex(weights: number[]): number {
  let ticket = Math.random() * weights.reduce((sum, w) => sum + w, 0);
  for (const [index, weight] of weights.entries()) {
    ticket -= weight;
    if (ticket < 0) return index;
  }
  return weights.length - 1;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function assignRoles(
  players: Player[],
  config: GameConfig,
  lastRoles: Record<string, Player["role"]> = {}
): Player[] {
  const { undercoverCount, mrWhiteCount, specialRoles, civilWord, undercoverWord } = config;

  const intruders = shuffle<Player["role"]>([
    ...Array<Player["role"]>(undercoverCount).fill("undercover"),
    ...Array<Player["role"]>(mrWhiteCount).fill("mr_white"),
  ]);
  const seats = [...players].sort((a, b) => a.order - b.order);
  const remaining = [...seats];
  const drawn = new Map<string, Player["role"]>();
  for (const role of intruders) {
    const weights = remaining.map((p) => {
      const last = lastRoles[roleKey(p.name)];
      return last && last !== "civil" ? REPEAT_WEIGHT : 1;
    });
    const [picked] = remaining.splice(drawIndex(weights), 1);
    if (picked) drawn.set(picked.id, role);
  }
  const words = { civil: civilWord, undercover: undercoverWord, mr_white: null };

  const assigned: Player[] = seats.map((p) => {
    const role = drawn.get(p.id) ?? "civil";
    return {
      ...p,
      role,
      word: words[role],
      specialRole: null,
      alive: true,
      loverPartnerId: undefined,
    };
  });

  // Assign special roles
  const activeSpecials = (Object.keys(specialRoles) as SpecialRole[]).filter(
    (k) => specialRoles[k]
  );

  for (const special of activeSpecials) {
    if (special === "amoureux") {
      const eligible = assigned.filter((p) => !p.specialRole);
      if (eligible.length >= 2) {
        const [a, b] = shuffle(eligible);
        if (a && b) {
          a.specialRole = "amoureux";
          b.specialRole = "amoureux";
          a.loverPartnerId = b.id;
          b.loverPartnerId = a.id;
        }
      }
      continue;
    }

    if (special === "chameleon") {
      // Caméléon must be a civil
      const eligible = assigned.filter((p) => p.role === "civil" && !p.specialRole);
      if (eligible.length > 0) {
        const target = shuffle(eligible)[0]!;
        target.specialRole = "chameleon";
        // Caméléon sees both words — store undercover word in a second field via word encoding
        // We encode as "civil|undercover" and decode in the reveal card
        target.word = shuffle([civilWord, undercoverWord]).join("|||");
      }
      continue;
    }

    const eligible = assigned.filter((p) => !p.specialRole);
    if (eligible.length > 0) {
      const target = shuffle(eligible)[0]!;
      target.specialRole = special;
    }
  }

  return assigned;
}

export function suggestRoleCounts(playerCount: number): {
  civilCount: number;
  undercoverCount: number;
  mrWhiteCount: number;
} {
  if (playerCount <= 4) return { civilCount: 2, undercoverCount: 1, mrWhiteCount: 0 };
  if (playerCount <= 6) return { civilCount: playerCount - 2, undercoverCount: 1, mrWhiteCount: 1 };
  if (playerCount <= 8) return { civilCount: playerCount - 3, undercoverCount: 2, mrWhiteCount: 1 };
  if (playerCount <= 10)
    return { civilCount: playerCount - 4, undercoverCount: 2, mrWhiteCount: 2 };
  return { civilCount: playerCount - 4, undercoverCount: 3, mrWhiteCount: 1 };
}
