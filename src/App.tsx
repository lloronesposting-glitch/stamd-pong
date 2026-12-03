import {useCallback, useEffect, useRef, useState} from 'react';
import {arcadeAudio} from './audio/synth';
import {GameHud} from './components/GameHud';
import {OverlayModal} from './components/OverlayModal';
import {TitleScreen} from './components/TitleScreen';
import {PongStandEngine} from './engine/pongEngine';
import {GameState, HudSnapshot, MatchConfig, MatchResult, PlayerSide} from './types/game';

const INITIAL_HUD: HudSnapshot = {
  leftScore: 0,
  rightScore: 0,
  leftCooldown: 0,
  rightCooldown: 0,
  leftActiveLabel: null,
  rightActiveLabel: null,
  leftShieldHits: 0,
  leftShieldTime: 0,
  rightShieldHits: 0,
  rightShieldTime: 0,
  timeStopRemaining: 0,
  timeStopOwner: null,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<PongStandEngine | null>(null);

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [muted, setMuted] = useState(false);
  const [config, setConfig] = useState<MatchConfig>({
    mode: '1P_CPU',
    leftStand: 'star_platinum',
    rightStand: 'the_world',
    targetScore: 7,
  });
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);

  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;

  const configRef = useRef<MatchConfig>(config);
  configRef.current = config;

  // Mount isolated 60fps Pong engine once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new PongStandEngine(canvas, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onGameOver: (result) => {
        setMatchResult(result);
        setGameState('GAME_OVER');
      },
    });

    engine.resizeCanvas();
    engine.startLoop();
    engineRef.current = engine;

    const handleResize = () => {
      engine.resizeCanvas();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleStartMatch = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    arcadeAudio.startBgm();
    setMatchResult(null);
    setGameState('PLAYING');
    engine.startNewMatch(configRef.current);
  }, []);

  const handleTogglePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (gameStateRef.current === 'PLAYING') {
      engine.setPaused(true);
      setGameState('PAUSED');
    } else if (gameStateRef.current === 'PAUSED') {
      engine.setPaused(false);
      setGameState('PLAYING');
    }
  }, []);

  const handleBackToMenu = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setMatchResult(null);
    setGameState('TITLE_MENU');
    engine.setAttractMode(true);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      arcadeAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleTriggerAbility = useCallback((side: PlayerSide) => {
    engineRef.current?.triggerTouchAbility(side);
  }, []);

  // Global keyboard bindings + window blur cleanup
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      arcadeAudio.startBgm();
      if (e.code === 'Escape') {
        if (gameStateRef.current === 'PLAYING' || gameStateRef.current === 'PAUSED') {
          e.preventDefault();
          handleTogglePause();
        }
        return;
      }

      if (gameStateRef.current === 'TITLE_MENU') {
        const activeTag = document.activeElement?.tagName;
        if (
          (e.code === 'Enter' || e.code === 'Space') &&
          activeTag !== 'BUTTON' &&
          activeTag !== 'A'
        ) {
          e.preventDefault();
          handleStartMatch();
        }
        return;
      }

      if (gameStateRef.current === 'PLAYING') {
        if (
          e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'Space'
        ) {
          e.preventDefault();
        }
        if (!e.repeat) {
          engineRef.current?.handleKeyDown(e.code);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engineRef.current?.handleKeyUp(e.code);
    };

    const onWindowBlur = () => {
      engineRef.current?.clearHeldKeys();
    };

    const onFirstInteraction = () => {
      arcadeAudio.startBgm();
    };

    window.addEventListener('pointerdown', onFirstInteraction, {once: true});
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    return () => {
      window.removeEventListener('pointerdown', onFirstInteraction);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [handleStartMatch, handleTogglePause]);

  return (
    <main className="relative flex h-dvh w-screen flex-col items-center justify-center overflow-hidden bg-[#0B0D14] select-none">
      {/* Top Perimeter HUD (Only visible during active play / pause / game over) */}
      {gameState !== 'TITLE_MENU' && (
        <GameHud
          mode={config.mode}
          leftStand={config.leftStand}
          rightStand={config.rightStand}
          targetScore={config.targetScore}
          hud={hud}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={handleTogglePause}
          onTriggerAbility={handleTriggerAbility}
        />
      )}

      {/* Isolated 20:9 Canvas Playfield Container */}
      <div
        className={
          gameState === 'TITLE_MENU'
            ? 'pointer-events-none absolute inset-0 flex items-center justify-center opacity-30'
            : 'relative flex w-full flex-1 items-center justify-center px-3 pb-3 min-h-0'
        }
      >
        <div
          className={
            gameState === 'TITLE_MENU'
              ? 'h-full w-full flex items-center justify-center'
              : 'flex h-full w-full max-w-[1600px] items-center justify-center'
          }
        >
          <canvas
            ref={canvasRef}
            className={
              gameState === 'TITLE_MENU'
                ? 'block h-full w-full object-contain'
                : 'block aspect-[20/9] max-h-full max-w-full rounded-lg border border-slate-800 bg-[#0B0D14] shadow-2xl'
            }
          />
        </div>
      </div>

      {/* Title & Character Select Screen */}
      {gameState === 'TITLE_MENU' && (
        <div className="absolute inset-0 z-20 flex flex-col bg-[#0B0D14]/78">
          <TitleScreen
            config={config}
            muted={muted}
            onChangeConfig={setConfig}
            onToggleMute={handleToggleMute}
            onStart={handleStartMatch}
          />
        </div>
      )}

      {/* Pause & Victory Overlay */}
      {(gameState === 'PAUSED' || gameState === 'GAME_OVER') && (
        <OverlayModal
          gameState={gameState}
          mode={config.mode}
          result={matchResult}
          onResume={handleTogglePause}
          onRestart={handleStartMatch}
          onBackToMenu={handleBackToMenu}
        />
      )}
    </main>
  );
}
