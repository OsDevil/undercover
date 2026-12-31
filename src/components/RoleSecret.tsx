import { ShieldQuestion } from "lucide-react";
import { getWordDisplay } from "@/lib/gameLogic";
import type { Player } from "@/lib/types";

/** Ce qu'un joueur voit de lui, à la distribution comme en le revoyant. */
export function RoleSecret({ player, loverName }: { player: Player; loverName?: string }) {
  const word = getWordDisplay(player);
  return (
    <>
      {player.role === "mr_white" ? (
        <div className="flex flex-col items-center gap-3">
          <span className="text-xs font-black uppercase tracking-widest px-3 py-1 rounded-full text-slate-300 bg-slate-400/20">
            MR. WHITE
          </span>
          <ShieldQuestion className="w-12 h-12 text-slate-400" strokeWidth={1.5} />
          <p className="text-slate-300 text-sm font-semibold text-center">
            Tu n&apos;as pas de mot
          </p>
          <p className="text-slate-500 text-xs text-center leading-relaxed">
            Fais semblant de savoir — si tu es éliminé tu pourras deviner
          </p>
        </div>
      ) : player.specialRole === "chameleon" ? (
        <div className="flex flex-col items-center gap-2">
          <p className="text-xs text-slate-400 text-center leading-relaxed">
            L&apos;un de ces mots est le tien :
          </p>
          <p className="text-2xl font-black text-white text-center leading-tight">{word.primary}</p>
          <p className="text-slate-500 text-sm">ou</p>
          <p className="text-2xl font-black text-white text-center leading-tight">
            {word.secondary}
          </p>
        </div>
      ) : (
        <p className="text-4xl font-black text-white text-center leading-tight">{word.primary}</p>
      )}

      {player.specialRole === "amoureux" && loverName && (
        <div className="px-3 py-2 rounded-xl bg-orange-500/15 border border-orange-500/25 text-center">
          <p className="text-xs text-orange-400">Ton Amoureux·se&nbsp;:</p>
          <p className="font-black text-orange-300 text-sm mt-0.5">{loverName}</p>
        </div>
      )}
    </>
  );
}
