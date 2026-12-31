"use client";

import { Eye } from "lucide-react";
import { useState } from "react";
import { SPECIAL_LABEL } from "@/components/RoleCard";
import { RoleSecret } from "@/components/RoleSecret";
import { getAvatar } from "@/lib/gameLogic";
import type { Player } from "@/lib/types";

function HoldCard({ player, loverName }: { player: Player; loverName?: string }) {
  const [shown, setShown] = useState(false);
  const hide = () => setShown(false);
  return (
    <button
      type="button"
      aria-label="Maintenir pour voir mon mot"
      onPointerDown={() => setShown(true)}
      onPointerUp={hide}
      onPointerLeave={hide}
      onPointerCancel={hide}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") setShown(true);
      }}
      onKeyUp={hide}
      onBlur={hide}
      onContextMenu={(e) => e.preventDefault()}
      className="w-full min-h-80 p-6 rounded-2xl bg-gradient-to-br from-violet-900 to-purple-950 flex flex-col items-center justify-center gap-4 select-none touch-none [-webkit-touch-callout:none]"
    >
      {shown ? (
        <>
          {player.specialRole && (
            <span className="text-xs font-black uppercase tracking-widest text-orange-300">
              {SPECIAL_LABEL[player.specialRole]}
            </span>
          )}
          <RoleSecret player={player} loverName={loverName} />
        </>
      ) : (
        <>
          <Eye className="w-8 h-8 text-violet-300" strokeWidth={1.5} />
          <span className="text-sm text-violet-300 font-semibold">Maintiens pour voir</span>
        </>
      )}
    </button>
  );
}

export function ReviewWord({ players, onClose }: { players: Player[]; onClose: () => void }) {
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const alive = players.filter((p) => p.alive).sort((a, b) => a.order - b.order);
  const player = alive.find((p) => p.id === playerId);

  return (
    <main className="flex flex-col min-h-dvh max-w-sm mx-auto w-full items-center justify-center gap-4 px-4 py-6 bg-[var(--bg)] text-center">
      {!player ? (
        <>
          <h2 className="text-xl font-black text-[var(--text)]">Qui veut revoir son mot ?</h2>
          <div className="w-full grid grid-cols-2 gap-2">
            {alive.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlayerId(p.id)}
                className="min-h-12 px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] font-semibold text-[var(--text)] truncate"
              >
                {getAvatar(p.order)} {p.name}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <h2 className="text-xl font-black text-[var(--text)]">
            {ready ? player.name : `Passe le téléphone à ${player.name}`}
          </h2>
          {ready ? (
            <HoldCard
              player={player}
              loverName={players.find((p) => p.id === player.loverPartnerId)?.name}
            />
          ) : (
            <button
              type="button"
              onClick={() => setReady(true)}
              className="w-full h-14 rounded-2xl bg-gradient-to-r from-violet-600 to-purple-700 text-white font-bold"
            >
              Je suis {player.name}
            </button>
          )}
        </>
      )}
      <button type="button" onClick={onClose} className="h-12 px-6 text-[var(--text-muted)]">
        Retour à la partie
      </button>
    </main>
  );
}
