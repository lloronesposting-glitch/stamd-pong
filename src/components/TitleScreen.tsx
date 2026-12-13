import {Download, Shuffle, Volume2, VolumeX} from 'lucide-react';
import {useState} from 'react';
import {STAND_BY_ID, STAND_CHARACTERS} from '../data/characters';
import {GameMode, MatchConfig, PlayerSide, StandId} from '../types/game';

interface TitleScreenProps {
  config: MatchConfig;
  muted: boolean;
  onChangeConfig: (next: MatchConfig) => void;
  onToggleMute: () => void;
  onStart: () => void;
}

export function TitleScreen({
  config,
  muted,
  onChangeConfig,
  onToggleMute,
  onStart,
}: TitleScreenProps) {
  const [editingSide, setEditingSide] = useState<PlayerSide>('left');

  const activeStandId = editingSide === 'left' ? config.leftStand : config.rightStand;
  const leftChar = STAND_BY_ID[config.leftStand];
  const rightChar = STAND_BY_ID[config.rightStand];

  const handleSelectStand = (id: StandId) => {
    if (editingSide === 'left') {
      onChangeConfig({...config, leftStand: id});
    } else {
      onChangeConfig({...config, rightStand: id});
    }
  };

  const handleRandomizeRival = () => {
    const others = STAND_CHARACTERS.filter((c) => c.id !== config.leftStand);
    const pick = others[Math.floor(Math.random() * others.length)] ?? STAND_CHARACTERS[0];
    onChangeConfig({...config, rightStand: pick.id});
  };

  return (
    <div className="relative z-10 flex h-full w-full flex-col justify-between overflow-y-auto px-6 py-5 md:px-10 md:py-7">
      {/* Top Row: Bespoke SVG Lockup + Audio Toggle */}
      <div className="mx-auto flex w-full max-w-6xl items-start justify-between gap-6">
        <div className="flex flex-col gap-1.5">
          <svg
            viewBox="0 0 360 64"
            className="h-12 w-auto md:h-14"
            role="img"
            aria-label="Stand Pong"
          >
            <defs>
              <linearGradient id="standPongGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor={leftChar.primaryColor} />
                <stop offset="50%" stopColor="#F8FAFC" />
                <stop offset="100%" stopColor={rightChar.primaryColor} />
              </linearGradient>
            </defs>
            {/* Dynamic manga speed slash */}
            <polygon points="0,54 32,8 42,8 10,54" fill={leftChar.primaryColor} opacity="0.9" />
            <polygon points="18,54 50,8 56,8 24,54" fill={rightChar.primaryColor} opacity="0.75" />
            <text
              x="66"
              y="50"
              fill="url(#standPongGrad)"
              fontFamily="Big Shoulders Display, sans-serif"
              fontWeight="900"
              fontSize="54"
              letterSpacing="2"
            >
              STAND PONG
            </text>
          </svg>
          <p className="text-xs font-medium tracking-wide text-slate-400">
            Duelo arcade por barras · 6 poderes únicos · Recarga 15–25s
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!(typeof window !== 'undefined' && (window as unknown as {__STAND_PONG_STANDALONE__?: boolean}).__STAND_PONG_STANDALONE__) && (
            <a
              href="./assets/aistudio/index.html"
              download="index.html"
              className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-700/80 bg-[#121624]/90 px-3.5 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4 text-amber-400" />
              <span>Descargar index.html</span>
            </a>
          )}

          <button
            type="button"
            onClick={onToggleMute}
            className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-700/80 bg-[#121624]/90 px-3.5 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
            aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
          >
            {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4 text-emerald-400" />}
            <span>{muted ? 'Silencio' : 'Audio'}</span>
          </button>
        </div>
      </div>

      {/* Main Content: Match Config + 6 Stand Bar Selection */}
      <div className="mx-auto my-auto flex w-full max-w-6xl flex-col gap-5 py-4">
        {/* Controls Row: Mode, Target Score, and Active Side Picker */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/90 pb-4">
          <div className="flex flex-wrap items-center gap-4">
            {/* Game Mode Switch */}
            <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#111522]/95 p-1">
              {(['1P_CPU', '2P_LOCAL'] as GameMode[]).map((modeOption) => {
                const active = config.mode === modeOption;
                return (
                  <button
                    key={modeOption}
                    type="button"
                    onClick={() => onChangeConfig({...config, mode: modeOption})}
                    className={`h-9 rounded px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-100 text-slate-950'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {modeOption === '1P_CPU' ? '1 Jugador vs CPU' : '2 Jugadores Local'}
                  </button>
                );
              })}
            </div>

            {/* Points to Win */}
            <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#111522]/95 p-1">
              {[5, 7, 11].map((pts) => {
                const active = config.targetScore === pts;
                return (
                  <button
                    key={pts}
                    type="button"
                    onClick={() => onChangeConfig({...config, targetScore: pts})}
                    className={`h-9 rounded px-3 text-xs font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-100 text-slate-950'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    A {pts} pts
                  </button>
                );
              })}
            </div>
          </div>

          {/* Side Selector Tabs (P1 vs P2/CPU) */}
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-md border border-slate-800 bg-[#111522]/95 p-1">
              <button
                type="button"
                onClick={() => setEditingSide('left')}
                className={`inline-flex h-9 items-center gap-2 rounded px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  editingSide === 'left'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span
                  className="inline-block h-3.5 w-1.5 rounded-xs"
                  style={{backgroundColor: leftChar.primaryColor}}
                />
                <span>J1: {leftChar.name}</span>
              </button>
              <button
                type="button"
                onClick={() => setEditingSide('right')}
                className={`inline-flex h-9 items-center gap-2 rounded px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  editingSide === 'right'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span
                  className="inline-block h-3.5 w-1.5 rounded-xs"
                  style={{backgroundColor: rightChar.primaryColor}}
                />
                <span>{config.mode === '1P_CPU' ? 'CPU' : 'J2'}: {rightChar.name}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleRandomizeRival}
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-slate-800 bg-[#111522]/95 px-3 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0"
              title="Elegir rival al azar"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>Rival azar</span>
            </button>
          </div>
        </div>

        {/* 6 Stand Bars Grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {STAND_CHARACTERS.map((char) => {
            const isSelectedActive = activeStandId === char.id;
            const isLeftPick = config.leftStand === char.id;
            const isRightPick = config.rightStand === char.id;

            return (
              <button
                key={char.id}
                type="button"
                onClick={() => handleSelectStand(char.id)}
                style={{
                  borderColor: isSelectedActive ? char.primaryColor : undefined,
                }}
                className={`group relative flex items-stretch gap-4 rounded-lg border p-4 text-left transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                  isSelectedActive
                    ? 'bg-[#171C2E]/95'
                    : 'border-slate-800/90 bg-[#111522]/90 hover:border-slate-600'
                }`}
              >
                {/* Visual representation of the playable Bar (Paddle) */}
                <div className="flex shrink-0 items-center justify-center px-1">
                  <div
                    className="relative h-16 w-4 rounded-sm transition-transform duration-150 group-hover:scale-105"
                    style={{
                      backgroundColor: char.primaryColor,
                      boxShadow: `0 0 16px ${char.glowColor}`,
                    }}
                  >
                    <span
                      className="absolute top-1.5 bottom-1.5 right-0.5 w-1 rounded-xs"
                      style={{backgroundColor: char.secondaryColor}}
                    />
                  </div>
                </div>

                <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-2xl font-extrabold tracking-wide text-white leading-none">
                      {char.name}
                    </span>
                    <span className="text-xs font-semibold text-slate-400 tabular-nums whitespace-nowrap">
                      {isLeftPick && isRightPick
                        ? 'J1 · ' + (config.mode === '1P_CPU' ? 'CPU' : 'J2')
                        : isLeftPick
                        ? 'J1'
                        : isRightPick
                        ? config.mode === '1P_CPU'
                          ? 'CPU'
                          : 'J2'
                        : ''}
                    </span>
                  </div>

                  <p
                    className="text-xs font-semibold tabular-nums"
                    style={{color: char.secondaryColor}}
                  >
                    {char.abilityName} · {char.cooldownSeconds}s
                  </p>

                  <p className="text-xs leading-relaxed text-slate-300">
                    {char.shortDesc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Row: Primary Start CTA + Single Control Hint Line */}
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-4 border-t border-slate-800/80 pt-4 sm:flex-row">
        <p className="text-xs font-medium text-slate-400">
          {config.mode === '1P_CPU'
            ? 'W/S o ↑/↓ Mover · E o Shift Der. Activar poder (20s) · Esc Pausa'
            : 'J1: W/S + E · J2: ↑/↓ + Shift Der. (20s) · Esc Pausa'}
        </p>

        <button
          type="button"
          onClick={onStart}
          className="h-11 rounded-md bg-slate-100 px-8 font-display text-2xl font-black tracking-wider text-slate-950 transition-transform duration-150 hover:scale-[1.02] hover:bg-white active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
        >
          JUGAR
        </button>
      </div>
    </div>
  );
}
