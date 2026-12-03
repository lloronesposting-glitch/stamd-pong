import {Pause, Volume2, VolumeX, Zap} from 'lucide-react';
import {STAND_BY_ID} from '../data/characters';
import {GameMode, HudSnapshot, PlayerSide, StandId} from '../types/game';

interface GameHudProps {
  mode: GameMode;
  leftStand: StandId;
  rightStand: StandId;
  targetScore: number;
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onTriggerAbility: (side: PlayerSide) => void;
}

export function GameHud({
  mode,
  leftStand,
  rightStand,
  targetScore,
  hud,
  muted,
  onToggleMute,
  onPause,
  onTriggerAbility,
}: GameHudProps) {
  const leftChar = STAND_BY_ID[leftStand];
  const rightChar = STAND_BY_ID[rightStand];

  const leftReady = hud.leftCooldown <= 0.05;
  const rightReady = hud.rightCooldown <= 0.05;
  const leftMaxCd = leftChar.cooldownSeconds;
  const rightMaxCd = rightChar.cooldownSeconds;
  const leftPct = Math.max(0, Math.min(100, ((leftMaxCd - hud.leftCooldown) / leftMaxCd) * 100));
  const rightPct = Math.max(0, Math.min(100, ((rightMaxCd - hud.rightCooldown) / rightMaxCd) * 100));

  return (
    <header className="flex w-full max-w-[1600px] items-center justify-between gap-4 px-3 py-2.5">
      {/* Left Player Status */}
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div
          className="h-10 w-2.5 shrink-0 rounded-xs"
          style={{
            backgroundColor: leftChar.primaryColor,
            boxShadow: leftReady ? `0 0 12px ${leftChar.glowColor}` : 'none',
          }}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-baseline gap-2">
            <span className="font-display text-xl font-extrabold tracking-wide text-white truncate">
              {leftChar.name}
            </span>
            <span className="hidden text-xs text-slate-400 sm:inline whitespace-nowrap">
              · {leftChar.abilityName}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="h-1.5 w-28 overflow-hidden rounded-xs bg-slate-800 sm:w-36">
              <div
                className="h-full transition-all duration-100"
                style={{
                  width: `${leftPct}%`,
                  backgroundColor: leftReady ? leftChar.primaryColor : '#64748B',
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => onTriggerAbility('left')}
              disabled={!leftReady}
              className={`inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums whitespace-nowrap ${
                leftReady ? 'text-white hover:underline' : 'text-slate-400 cursor-default'
              }`}
            >
              <Zap className="h-3 w-3" style={{color: leftReady ? leftChar.secondaryColor : '#64748B'}} />
              {hud.leftActiveLabel
                ? hud.leftActiveLabel
                : hud.leftShieldHits > 0
                ? `ESCUDO ${hud.leftShieldHits}/3 · ${Math.ceil(hud.leftShieldTime)}s`
                : leftReady
                ? mode === '1P_CPU'
                  ? 'LISTO · E / Shift'
                  : 'LISTO · E'
                : `${hud.leftCooldown.toFixed(1)}s`}
            </button>
          </div>
        </div>
      </div>

      {/* Center Score & Utility Controls */}
      <div className="flex shrink-0 items-center gap-4">
        <button
          type="button"
          onClick={onToggleMute}
          className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-800 bg-[#121624] text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
          aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
        >
          {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
        </button>

        <div className="flex items-center gap-3 px-2">
          <span
            className="font-display text-4xl font-black tabular-nums leading-none"
            style={{color: leftChar.primaryColor}}
          >
            {hud.leftScore}
          </span>
          <div className="flex flex-col items-center">
            <span className="font-mono text-xs font-bold text-slate-500 tabular-nums">
              {hud.timeStopRemaining > 0
                ? `${hud.timeStopRemaining.toFixed(1)}s`
                : `A ${targetScore}`}
            </span>
          </div>
          <span
            className="font-display text-4xl font-black tabular-nums leading-none"
            style={{color: rightChar.primaryColor}}
          >
            {hud.rightScore}
          </span>
        </div>

        <button
          type="button"
          onClick={onPause}
          className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-800 bg-[#121624] text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
          aria-label="Pausar juego"
        >
          <Pause className="h-4 w-4" />
        </button>
      </div>

      {/* Right Player / CPU Status */}
      <div className="flex min-w-0 flex-1 items-center justify-end gap-3 text-right">
        <div className="flex min-w-0 flex-1 flex-col items-end gap-1">
          <div className="flex items-baseline justify-end gap-2">
            <span className="hidden text-xs text-slate-400 sm:inline whitespace-nowrap">
              {rightChar.abilityName} ·
            </span>
            <span className="font-display text-xl font-extrabold tracking-wide text-white truncate">
              {rightChar.name}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => onTriggerAbility('right')}
              disabled={!rightReady || mode === '1P_CPU'}
              className={`inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums whitespace-nowrap ${
                rightReady && mode === '2P_LOCAL' ? 'text-white hover:underline' : 'text-slate-400 cursor-default'
              }`}
            >
              {hud.rightActiveLabel
                ? hud.rightActiveLabel
                : hud.rightShieldHits > 0
                ? `ESCUDO ${hud.rightShieldHits}/3 · ${Math.ceil(hud.rightShieldTime)}s`
                : rightReady
                ? mode === '1P_CPU'
                  ? 'CPU LISTO'
                  : 'LISTO · Shift Der.'
                : `${hud.rightCooldown.toFixed(1)}s`}
              <Zap className="h-3 w-3" style={{color: rightReady ? rightChar.secondaryColor : '#64748B'}} />
            </button>

            <div className="h-1.5 w-28 overflow-hidden rounded-xs bg-slate-800 sm:w-36">
              <div
                className="ml-auto h-full transition-all duration-100"
                style={{
                  width: `${rightPct}%`,
                  backgroundColor: rightReady ? rightChar.primaryColor : '#64748B',
                }}
              />
            </div>
          </div>
        </div>

        <div
          className="h-10 w-2.5 shrink-0 rounded-xs"
          style={{
            backgroundColor: rightChar.primaryColor,
            boxShadow: rightReady ? `0 0 12px ${rightChar.glowColor}` : 'none',
          }}
        />
      </div>
    </header>
  );
}
