import {STAND_BY_ID} from '../data/characters';
import {GameMode, GameState, MatchResult} from '../types/game';

interface OverlayModalProps {
  gameState: Extract<GameState, 'PAUSED' | 'GAME_OVER'>;
  mode: GameMode;
  result: MatchResult | null;
  onResume: () => void;
  onRestart: () => void;
  onBackToMenu: () => void;
}

export function OverlayModal({
  gameState,
  mode,
  result,
  onResume,
  onRestart,
  onBackToMenu,
}: OverlayModalProps) {
  if (gameState === 'PAUSED') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
        <div className="w-full max-w-sm rounded-lg border border-slate-700 bg-[#121624] p-6 text-center shadow-2xl">
          <h2 className="font-display text-4xl font-black tracking-wide text-white">
            PAUSA
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Presiona Esc para continuar el duelo
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="h-11 rounded-md bg-slate-100 px-5 text-sm font-bold text-slate-950 transition-colors hover:bg-white whitespace-nowrap"
            >
              Reanudar
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="h-11 rounded-md border border-slate-700 bg-[#181D2F] px-5 text-sm font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap"
            >
              Reiniciar partida
            </button>
            <button
              type="button"
              onClick={onBackToMenu}
              className="h-11 rounded-md border border-slate-800 px-5 text-sm font-medium text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-200 whitespace-nowrap"
            >
              Cambiar personaje
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!result) return null;

  const winnerChar =
    result.winner === 'left' ? STAND_BY_ID[result.leftStand] : STAND_BY_ID[result.rightStand];
  const winnerLabel =
    result.winner === 'left'
      ? 'Jugador 1'
      : mode === '1P_CPU'
      ? 'CPU'
      : 'Jugador 2';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-md rounded-lg border border-slate-700 bg-[#121624] p-7 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex items-center justify-center gap-3">
          <span
            className="inline-block h-10 w-2.5 rounded-xs"
            style={{
              backgroundColor: winnerChar.primaryColor,
              boxShadow: `0 0 18px ${winnerChar.glowColor}`,
            }}
          />
          <div className="text-left">
            <p className="text-xs font-semibold text-slate-400">
              Victoria de {winnerLabel}
            </p>
            <h2
              className="font-display text-4xl font-black tracking-wide leading-none"
              style={{color: winnerChar.primaryColor}}
            >
              {winnerChar.name}
            </h2>
          </div>
        </div>

        <div className="my-5 flex items-center justify-center gap-6 border-y border-slate-800 py-4">
          <span className="font-display text-5xl font-black tabular-nums text-white">
            {result.leftScore}
          </span>
          <span className="font-mono text-sm font-bold text-slate-500">—</span>
          <span className="font-display text-5xl font-black tabular-nums text-white">
            {result.rightScore}
          </span>
        </div>

        <div className="mb-6 flex items-center justify-center gap-4 text-xs text-slate-400 tabular-nums">
          <span>Racha máxima: {result.longestRally}</span>
          <span aria-hidden="true">·</span>
          <span>Poderes J1: {result.abilitiesUsedLeft}</span>
          <span aria-hidden="true">·</span>
          <span>
            Poderes {mode === '1P_CPU' ? 'CPU' : 'J2'}: {result.abilitiesUsedRight}
          </span>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onRestart}
            className="h-11 flex-1 rounded-md bg-slate-100 px-5 text-sm font-bold text-slate-950 transition-colors hover:bg-white whitespace-nowrap"
          >
            Jugar de nuevo
          </button>
          <button
            type="button"
            onClick={onBackToMenu}
            className="h-11 flex-1 rounded-md border border-slate-700 bg-[#181D2F] px-5 text-sm font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap"
          >
            Cambiar personaje
          </button>
        </div>
      </div>
    </div>
  );
}
