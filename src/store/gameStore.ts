"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { checkVictory, getLoverPartner, pickFirstSpeaker } from "@/lib/gameLogic";
import { assignRoles, roleKey } from "@/lib/roleAssigner";
import type { EliminationEntry, GameConfig, GameState, Player } from "@/lib/types";

interface GameStore extends GameState {
  /** Dernier rôle tiré par joueur, gardé d'une partie à l'autre. */
  lastRoles: Record<string, Player["role"]>;

  // Lobby
  addPlayer: (name: string) => void;
  removePlayer: (id: string) => void;
  reorderPlayers: (orderedIds: string[]) => void;

  // Config
  setConfig: (config: GameConfig) => void;

  // Game start
  startGame: () => void;

  // Reveal
  advanceReveal: () => void;
  dismissPendingReveal: () => void;

  // Game loop
  setPhase: (phase: GameState["phase"]) => void;
  eliminatePlayer: (playerId: string) => void;
  resolveVengeance: (targetId: string | null) => void;
  resolveMrWhiteGuess: (won: boolean) => void;

  // Reset
  reset: () => void;
  resetToLobby: () => void;
}

const DEFAULT_CONFIG: GameConfig = {
  civilCount: 3,
  undercoverCount: 1,
  mrWhiteCount: 0,
  specialRoles: {},
  difficulty: "medium",
  civilWord: "",
  undercoverWord: "",
  timerEnabled: false,
  timerDuration: 30,
  mrWhiteCanStart: false,
};

const INITIAL_STATE: GameState = {
  players: [],
  config: DEFAULT_CONFIG,
  phase: "lobby",
  round: 1,
  revealIndex: 0,
  eliminatedLog: [],
  pendingReveal: [],
  pendingVengeanceId: null,
  pendingMrWhiteId: null,
  winners: null,
  firstSpeakerId: null,
};

function findEliminatedMrWhite(
  target: Player,
  loverPartner: Player | null | undefined
): Player | null {
  if (target.role === "mr_white") return target;
  if (loverPartner?.role === "mr_white") return loverPartner;
  return null;
}

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => ({
      ...INITIAL_STATE,
      lastRoles: {},

      addPlayer: (name) => {
        const { players } = get();
        const trimmed = name.trim();
        if (!trimmed || players.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) return;
        const newPlayer: Player = {
          id: crypto.randomUUID(),
          name: trimmed,
          order: players.length,
          role: "civil",
          specialRole: null,
          word: null,
          alive: true,
        };
        set({ players: [...players, newPlayer] });
      },

      removePlayer: (id) => {
        const { players } = get();
        const filtered = players.filter((p) => p.id !== id);
        const reordered = filtered.map((p, i) => ({ ...p, order: i }));
        set({ players: reordered });
      },

      reorderPlayers: (orderedIds) => {
        const { players } = get();
        const reordered = orderedIds
          .map((id, i) => {
            const p = players.find((pl) => pl.id === id);
            return p ? { ...p, order: i } : null;
          })
          .filter(Boolean) as Player[];
        set({ players: reordered });
      },

      setConfig: (config) => set({ config }),

      startGame: () => {
        const { players, lastRoles, config: saved } = get();
        // Mots tirés seulement : en saisie libre, l'organisateur a choisi le camp de chaque mot.
        const swap = saved.difficulty !== "custom" && Math.random() < 0.5;
        const config = swap
          ? { ...saved, civilWord: saved.undercoverWord, undercoverWord: saved.civilWord }
          : saved;
        const assigned = assignRoles(players, config, lastRoles);
        const drawn = Object.fromEntries(assigned.map((p) => [roleKey(p.name), p.role]));
        set({
          config,
          lastRoles: { ...lastRoles, ...drawn },
          players: assigned,
          phase: "reveal",
          round: 1,
          revealIndex: 0,
          eliminatedLog: [],
          pendingReveal: [],
          winners: null,
          firstSpeakerId: pickFirstSpeaker(assigned, config),
          pendingVengeanceId: null,
          pendingMrWhiteId: null,
        });
      },

      advanceReveal: () => {
        const { revealIndex, players } = get();
        const sorted = [...players].sort((a, b) => a.order - b.order);
        if (revealIndex + 1 >= sorted.length) {
          set({ phase: "playing" });
        } else {
          set({ revealIndex: revealIndex + 1 });
        }
      },

      dismissPendingReveal: () => set({ pendingReveal: [] }),

      setPhase: (phase) => set({ phase }),

      eliminatePlayer: (playerId) => {
        const { players, eliminatedLog, round, config } = get();
        const target = players.find((p) => p.id === playerId);
        if (!target || !target.alive) return;

        const entry: EliminationEntry = {
          round,
          playerId: target.id,
          playerName: target.name,
          role: target.role,
          specialRole: target.specialRole,
        };

        let updatedPlayers = players.map((p) => (p.id === playerId ? { ...p, alive: false } : p));
        const newLog = [...eliminatedLog, entry];
        const justEliminated: EliminationEntry[] = [entry];

        // Amoureux cascade: if lover dies, partner dies too
        const loverPartner = getLoverPartner(updatedPlayers, playerId);
        if (loverPartner && loverPartner.alive) {
          updatedPlayers = updatedPlayers.map((p) =>
            p.id === loverPartner.id ? { ...p, alive: false } : p
          );
          const loverEntry: EliminationEntry = {
            round,
            playerId: loverPartner.id,
            playerName: loverPartner.name,
            role: loverPartner.role,
            specialRole: loverPartner.specialRole,
          };
          newLog.push(loverEntry);
          justEliminated.push(loverEntry);
        }

        // Jester check first (round 1)
        if (round === 1 && target.specialRole === "jester") {
          set({
            players: updatedPlayers,
            eliminatedLog: newLog,
            pendingReveal: justEliminated,
            winners: {
              team: "jester",
              winnerIds: [playerId],
              reason: `${target.name} était le Jester et a été éliminé au Tour 1 !`,
            },
            phase: "result",
          });
          return;
        }

        // Vengeuse fires first (even for mr_white who is also vengeuse)
        if (target.specialRole === "vengeuse") {
          set({
            players: updatedPlayers,
            eliminatedLog: newLog,
            pendingReveal: justEliminated,
            pendingVengeanceId: playerId,
            phase: "vengeance",
          });
          return;
        }

        // Mr. White eliminated (voted out OR died via amoureux cascade) → guess
        const mrWhiteVictim = findEliminatedMrWhite(target, loverPartner);
        if (mrWhiteVictim) {
          set({
            players: updatedPlayers,
            eliminatedLog: newLog,
            pendingReveal: justEliminated,
            pendingMrWhiteId: mrWhiteVictim.id,
            phase: "mr_white_guess",
          });
          return;
        }

        const victory = checkVictory(updatedPlayers, newLog, round);

        if (victory) {
          set({
            players: updatedPlayers,
            eliminatedLog: newLog,
            pendingReveal: justEliminated,
            winners: victory,
            phase: "result",
          });
          return;
        }

        set({
          players: updatedPlayers,
          eliminatedLog: newLog,
          pendingReveal: justEliminated,
          pendingVengeanceId: null,
          pendingMrWhiteId: null,
          phase: "playing",
          round: round + 1,
          firstSpeakerId: pickFirstSpeaker(updatedPlayers, config),
        });
      },

      resolveVengeance: (targetId) => {
        const { players, eliminatedLog, round, config, pendingVengeanceId } = get();
        const vengeuse = players.find((p) => p.id === pendingVengeanceId);
        let updatedPlayers = players;
        let newLog = eliminatedLog;
        const justEliminated: EliminationEntry[] = [];

        if (targetId) {
          const target = players.find((p) => p.id === targetId);
          if (target?.alive) {
            updatedPlayers = players.map((p) => (p.id === targetId ? { ...p, alive: false } : p));
            const entry: EliminationEntry = {
              round,
              playerId: target.id,
              playerName: target.name,
              role: target.role,
              specialRole: target.specialRole,
            };
            newLog = [...eliminatedLog, entry];
            justEliminated.push(entry);

            // Amoureux cascade for vengeance target
            const loverPartner = getLoverPartner(updatedPlayers, targetId);
            if (loverPartner && loverPartner.alive) {
              updatedPlayers = updatedPlayers.map((p) =>
                p.id === loverPartner.id ? { ...p, alive: false } : p
              );
              const loverEntry: EliminationEntry = {
                round,
                playerId: loverPartner.id,
                playerName: loverPartner.name,
                role: loverPartner.role,
                specialRole: loverPartner.specialRole,
              };
              newLog.push(loverEntry);
              justEliminated.push(loverEntry);
            }

            // Mr. White killed by vengeance (or their lover cascade) gets to guess
            const mrWhiteVictim = findEliminatedMrWhite(target, loverPartner);
            if (mrWhiteVictim) {
              set({
                players: updatedPlayers,
                eliminatedLog: newLog,
                pendingReveal: justEliminated,
                pendingVengeanceId: null,
                pendingMrWhiteId: mrWhiteVictim.id,
                phase: "mr_white_guess",
              });
              return;
            }
          }
        }

        // Vengeuse herself was Mr. White — she gets her guess after resolving vengeance
        if (vengeuse?.role === "mr_white") {
          set({
            players: updatedPlayers,
            eliminatedLog: newLog,
            pendingReveal: justEliminated,
            pendingVengeanceId: null,
            pendingMrWhiteId: vengeuse.id,
            phase: "mr_white_guess",
          });
          return;
        }

        const victory = checkVictory(updatedPlayers, newLog, round);

        if (victory) {
          set({
            players: updatedPlayers,
            eliminatedLog: newLog,
            pendingReveal: justEliminated,
            pendingVengeanceId: null,
            winners: victory,
            phase: "result",
          });
          return;
        }

        set({
          players: updatedPlayers,
          eliminatedLog: newLog,
          pendingReveal: justEliminated,
          pendingVengeanceId: null,
          phase: "playing",
          round: round + 1,
          firstSpeakerId: pickFirstSpeaker(updatedPlayers, config),
        });
      },

      resolveMrWhiteGuess: (won) => {
        const { players, eliminatedLog, round, pendingMrWhiteId, config } = get();
        const mrWhite = players.find((p) => p.id === pendingMrWhiteId);

        if (won && mrWhite) {
          set({
            winners: {
              team: "mr_white",
              winnerIds: [mrWhite.id],
              reason: `${mrWhite.name} (Mr. White) a trouvé le bon mot et remporte la partie !`,
            },
            phase: "result",
            pendingMrWhiteId: null,
            pendingReveal: [],
          });
          return;
        }

        // Failed guess — ensure Mr. White stays out, then resolve victory
        const updatedPlayers = players.map((p) =>
          p.id === pendingMrWhiteId ? { ...p, alive: false } : p
        );
        const victory = checkVictory(updatedPlayers, eliminatedLog, round);
        if (victory) {
          set({
            players: updatedPlayers,
            winners: victory,
            phase: "result",
            pendingMrWhiteId: null,
            pendingReveal: [],
          });
          return;
        }

        // No victory yet — game continues without Mr. White
        set({
          players: updatedPlayers,
          pendingMrWhiteId: null,
          pendingReveal: [],
          phase: "playing",
          round: round + 1,
          firstSpeakerId: pickFirstSpeaker(updatedPlayers, config),
        });
      },

      reset: () => set(INITIAL_STATE),

      resetToLobby: () => {
        const { players, config } = get();
        // Custom words were typed in by hand — the organizer already knows them, so
        // keep them. Rolled words stay hidden from the organizer, so clear those to
        // force a fresh (never-seen) pair next game.
        const isCustom = config.difficulty === "custom";
        set({
          ...INITIAL_STATE,
          config: {
            ...config,
            civilWord: isCustom ? config.civilWord : "",
            undercoverWord: isCustom ? config.undercoverWord : "",
          },
          players: players.map((p, i) => ({
            id: p.id,
            name: p.name,
            order: i,
            role: "civil",
            specialRole: null,
            word: null,
            alive: true,
          })),
        });
      },
    }),
    {
      name: "undercover-game",
      partialize: (state) => ({
        players: state.players,
        lastRoles: state.lastRoles,
        config: state.config,
        phase: state.phase,
        round: state.round,
        revealIndex: state.revealIndex,
        eliminatedLog: state.eliminatedLog,
        pendingReveal: state.pendingReveal,
        pendingVengeanceId: state.pendingVengeanceId,
        pendingMrWhiteId: state.pendingMrWhiteId,
        winners: state.winners,
        firstSpeakerId: state.firstSpeakerId,
      }),
      // Migrate old persisted state missing newer fields
      merge: (persisted, current) => {
        const p = persisted as Partial<typeof current>;
        return {
          ...current,
          ...p,
          pendingReveal: p.pendingReveal ?? [],
          config: {
            ...DEFAULT_CONFIG,
            ...(p.config ?? {}),
          },
        };
      },
    }
  )
);
