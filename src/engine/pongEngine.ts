import {arcadeAudio} from '../audio/synth';
import {STAND_BY_ID} from '../data/characters';
import {
  GameMode,
  HudSnapshot,
  MatchConfig,
  MatchResult,
  PlayerSide,
  StandId,
} from '../types/game';

export const WORLD_W = 1600;
export const WORLD_H = 720;

const PADDLE_W = 20;
const PADDLE_H = 114;
const LEFT_PADDLE_X = 64;
const RIGHT_PADDLE_X = WORLD_W - 64 - PADDLE_W;
const PADDLE_SPEED = 590;

const BALL_RADIUS = 10;
const BASE_BALL_SPEED = 510;
const MAX_BALL_SPEED = 1180;

interface PaddleState {
  x: number;
  y: number;
  vy: number;
  stand: StandId;
  cooldown: number;
  hitFlash: number;
  squash: number;
  starCharge: number;
  tuskCharge: number;
  kingCrimsonTimer: number;
  abilitiesUsed: number;
}

interface ShieldWall {
  side: PlayerSide;
  x: number;
  y: number;
  w: number;
  h: number;
  hitsLeft: number;
  maxHits: number;
  timeLeft: number;
  maxTime: number;
  flash: number;
}

interface BallSpinState {
  owner: PlayerSide;
  mode: 'TO_RIVAL' | 'TO_CASTER';
  bouncesLeft: number;
  totalBounces: number;
  snapDelay: number;
  pendingSnap: boolean;
}

interface StarDeflectState {
  owner: PlayerSide;
  triggerX: number;
  triggered: boolean;
}

interface BallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  trail: Array<{x: number; y: number; color: string}>;
  accentColor: string;
  isTuskShot: boolean;
  isStarShot: boolean;
  starDeflect: StarDeflectState | null;
  ballBreaker: BallSpinState | null;
  ballBreakerSource: PlayerSide | null;
  tuskAimSide: PlayerSide | null;
  frozenStoredVel: {vx: number; vy: number} | null;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: 'circle' | 'shard' | 'spark';
  rotation: number;
  vRot: number;
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface RailBeam {
  fromY: number;
  toY: number;
  fromX: number;
  toX: number;
  life: number;
  maxLife: number;
  colorA: string;
  colorB: string;
}

interface GhostLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  color: string;
}

interface MangaCallout {
  jp: string;
  romaji: string;
  color: string;
  secondaryColor: string;
  side: PlayerSide;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onGameOver: (result: MatchResult) => void;
}

export class PongStandEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private hudSyncTimer = 0;

  private running = false;
  private paused = false;
  private attractMode = true;

  private mode: GameMode = '1P_CPU';
  private targetScore = 7;

  private leftScore = 0;
  private rightScore = 0;
  private currentRally = 0;
  private longestRally = 0;

  private serveTimer = 0;
  private serveDirection: 1 | -1 = 1;
  private hitstopTimer = 0;
  private shakeMagnitude = 0;

  private timeStopRemaining = 0;
  private timeStopOwner: PlayerSide | null = null;
  private timeStopWave = 0;

  private speedLinesLife = 0;
  private speedLinesColor = '#8B5CF6';
  private crimsonFlashLife = 0;

  private leftPaddle: PaddleState;
  private rightPaddle: PaddleState;
  private ball: BallState;

  private leftShield: ShieldWall | null = null;
  private rightShield: ShieldWall | null = null;

  private particles: Particle[] = [];
  private rings: ShockRing[] = [];
  private beams: RailBeam[] = [];
  private ghostLines: GhostLine[] = [];
  private callout: MangaCallout | null = null;

  private heldKeys = new Set<string>();
  private cpuReactionOffset = 0;
  private cpuOffsetTimer = 0;
  private cpuAbilityCooldownBuffer = 1.5;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('No se pudo inicializar el contexto 2D del canvas.');
    }
    this.ctx = context;
    this.callbacks = callbacks;

    this.leftPaddle = this.createPaddle('left', 'star_platinum');
    this.rightPaddle = this.createPaddle('right', 'the_world');
    this.ball = this.createBall(1);

    this.setupAttractState();
  }

  private createPaddle(side: PlayerSide, stand: StandId): PaddleState {
    return {
      x: side === 'left' ? LEFT_PADDLE_X : RIGHT_PADDLE_X,
      y: WORLD_H / 2 - PADDLE_H / 2,
      vy: 0,
      stand,
      cooldown: 0,
      hitFlash: 0,
      squash: 0,
      starCharge: 0,
      tuskCharge: 0,
      kingCrimsonTimer: 0,
      abilitiesUsed: 0,
    };
  }

  private createBall(direction: 1 | -1): BallState {
    const angle = (Math.random() * 0.56 - 0.28);
    return {
      x: WORLD_W / 2,
      y: WORLD_H / 2,
      vx: Math.cos(angle) * BASE_BALL_SPEED * direction,
      vy: Math.sin(angle) * BASE_BALL_SPEED,
      trail: [],
      accentColor: '#F8FAFC',
      isTuskShot: false,
      isStarShot: false,
      starDeflect: null,
      ballBreaker: null,
      ballBreakerSource: null,
      tuskAimSide: null,
      frozenStoredVel: null,
    };
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      if (this.attractMode) {
        this.updateAttract(dt);
      } else if (this.running && !this.paused) {
        this.updateMatch(dt);
      }

      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public resizeCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(WORLD_W * dpr);
    const targetH = Math.round(WORLD_H * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
  }

  public setAttractMode(enabled: boolean): void {
    this.attractMode = enabled;
    if (enabled) {
      this.running = false;
      this.paused = false;
      this.setupAttractState();
    }
  }

  private setupAttractState(): void {
    this.leftPaddle = this.createPaddle('left', 'star_platinum');
    this.rightPaddle = this.createPaddle('right', 'tusk_act_4');
    this.leftShield = null;
    this.rightShield = null;
    this.timeStopRemaining = 0;
    this.timeStopOwner = null;
    this.callout = null;
    this.particles = [];
    this.rings = [];
    this.beams = [];
    this.ghostLines = [];
    this.ball = this.createBall(1);
    this.ball.vx = 380;
    this.ball.vy = 210;
  }

  public startNewMatch(config: MatchConfig): void {
    this.attractMode = false;
    this.running = true;
    this.paused = false;
    this.mode = config.mode;
    this.targetScore = config.targetScore;

    this.leftScore = 0;
    this.rightScore = 0;
    this.currentRally = 0;
    this.longestRally = 0;

    this.leftPaddle = this.createPaddle('left', config.leftStand);
    this.rightPaddle = this.createPaddle('right', config.rightStand);

    this.leftShield = null;
    this.rightShield = null;
    this.timeStopRemaining = 0;
    this.timeStopOwner = null;
    this.timeStopWave = 0;
    this.hitstopTimer = 0;
    this.shakeMagnitude = 0;
    this.speedLinesLife = 0;
    this.crimsonFlashLife = 0;
    this.callout = null;
    this.particles = [];
    this.rings = [];
    this.beams = [];
    this.ghostLines = [];
    this.heldKeys.clear();

    this.serveDirection = Math.random() < 0.5 ? 1 : -1;
    this.resetBallForServe(this.serveDirection);
    this.emitHudSnapshot();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.heldKeys.clear();
    }
  }

  public handleKeyDown(code: string): void {
    this.heldKeys.add(code);
    if (!this.running || this.paused || this.attractMode) return;

    if (this.mode === '1P_CPU') {
      if (code === 'KeyE' || code === 'ShiftRight') {
        this.tryActivateAbility('left');
      }
    } else {
      if (code === 'KeyE') {
        this.tryActivateAbility('left');
      } else if (code === 'ShiftRight') {
        this.tryActivateAbility('right');
      }
    }
  }

  public handleKeyUp(code: string): void {
    this.heldKeys.delete(code);
  }

  public clearHeldKeys(): void {
    this.heldKeys.clear();
  }

  public triggerTouchAbility(side: PlayerSide): void {
    if (!this.running || this.paused || this.attractMode) return;
    if (this.mode === '1P_CPU' && side === 'right') return;
    this.tryActivateAbility(side);
  }

  private resetBallForServe(direction: 1 | -1): void {
    this.ball = this.createBall(direction);
    this.serveTimer = 0.65;
    this.currentRally = 0;
  }

  private updateAttract(dt: number): void {
    // Gentle autonomous demo match behind Title screen
    const targetLeftY = this.ball.y - PADDLE_H / 2;
    const targetRightY = this.ball.y - PADDLE_H / 2;
    this.leftPaddle.y += (targetLeftY - this.leftPaddle.y) * Math.min(1, dt * 6);
    this.rightPaddle.y += (targetRightY - this.rightPaddle.y) * Math.min(1, dt * 6);
    this.leftPaddle.y = this.clamp(this.leftPaddle.y, 16, WORLD_H - PADDLE_H - 16);
    this.rightPaddle.y = this.clamp(this.rightPaddle.y, 16, WORLD_H - PADDLE_H - 16);

    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;

    if (this.ball.y - BALL_RADIUS <= 16) {
      this.ball.y = 16 + BALL_RADIUS;
      this.ball.vy = Math.abs(this.ball.vy);
    } else if (this.ball.y + BALL_RADIUS >= WORLD_H - 16) {
      this.ball.y = WORLD_H - 16 - BALL_RADIUS;
      this.ball.vy = -Math.abs(this.ball.vy);
    }

    if (
      this.ball.vx < 0 &&
      this.ball.x - BALL_RADIUS <= this.leftPaddle.x + PADDLE_W &&
      this.ball.x >= this.leftPaddle.x
    ) {
      this.ball.x = this.leftPaddle.x + PADDLE_W + BALL_RADIUS;
      this.ball.vx = Math.abs(this.ball.vx);
      this.ball.accentColor = STAND_BY_ID[this.leftPaddle.stand].primaryColor;
      this.spawnBurst(this.ball.x, this.ball.y, this.ball.accentColor, 8);
    }

    if (
      this.ball.vx > 0 &&
      this.ball.x + BALL_RADIUS >= this.rightPaddle.x &&
      this.ball.x <= this.rightPaddle.x + PADDLE_W
    ) {
      this.ball.x = this.rightPaddle.x - BALL_RADIUS;
      this.ball.vx = -Math.abs(this.ball.vx);
      this.ball.accentColor = STAND_BY_ID[this.rightPaddle.stand].primaryColor;
      this.spawnBurst(this.ball.x, this.ball.y, this.ball.accentColor, 8);
    }

    if (this.ball.x < 0 || this.ball.x > WORLD_W) {
      this.ball = this.createBall(this.ball.x < 0 ? 1 : -1);
      this.ball.vx *= 0.8;
    }

    this.ball.trail.push({x: this.ball.x, y: this.ball.y, color: this.ball.accentColor});
    if (this.ball.trail.length > 14) this.ball.trail.shift();
    this.updateVisualFX(dt);
  }

  private updateMatch(dt: number): void {
    this.updateVisualFX(dt);

    // Hitstop freeze frame for weighty anime impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.syncHudPeriodically(dt);
      return;
    }

    // Cooldowns & timers tick (time stop freezes opponent timers!)
    const leftFrozen = this.timeStopRemaining > 0 && this.timeStopOwner === 'right';
    const rightFrozen = this.timeStopRemaining > 0 && this.timeStopOwner === 'left';

    if (!leftFrozen) {
      this.tickPaddleTimers(this.leftPaddle, dt);
      if (this.leftShield) {
        this.leftShield.timeLeft -= dt;
        this.leftShield.flash = Math.max(0, this.leftShield.flash - dt * 4);
        if (this.leftShield.timeLeft <= 0) {
          this.shatterShield(this.leftShield);
          this.leftShield = null;
        }
      }
    }

    if (!rightFrozen) {
      this.tickPaddleTimers(this.rightPaddle, dt);
      if (this.rightShield) {
        this.rightShield.timeLeft -= dt;
        this.rightShield.flash = Math.max(0, this.rightShield.flash - dt * 4);
        if (this.rightShield.timeLeft <= 0) {
          this.shatterShield(this.rightShield);
          this.rightShield = null;
        }
      }
    }

    // Handle Time Stop countdown
    if (this.timeStopRemaining > 0) {
      this.timeStopRemaining -= dt;
      this.timeStopWave = Math.min(1, this.timeStopWave + dt * 2.4);
      if (this.timeStopRemaining <= 0) {
        this.timeStopRemaining = 0;
        const owner = this.timeStopOwner;
        this.timeStopOwner = null;
        arcadeAudio.playTimeResume();
        this.shakeMagnitude = Math.max(this.shakeMagnitude, 9);
        this.rings.push({
          x: this.ball.x,
          y: this.ball.y,
          radius: 14,
          maxRadius: 240,
          life: 0.35,
          maxLife: 0.35,
          color: '#F59E0B',
          lineWidth: 4,
        });
        if (this.ball.frozenStoredVel) {
          this.ball.vx = this.ball.frozenStoredVel.vx;
          this.ball.vy = this.ball.frozenStoredVel.vy;
          this.ball.frozenStoredVel = null;
          this.ball.accentColor = '#F59E0B';
          this.speedLinesLife = 0.4;
          this.speedLinesColor = '#F59E0B';
          this.spawnBurst(this.ball.x, this.ball.y, '#F59E0B', 22);
          if (owner) {
            this.triggerCallout(owner, '無駄無駄!', 'TIME RESUMES!', '#F59E0B', '#10B981');
          }
        }
      }
    }

    // Paddle Movement (skipped if frozen by opponent's The World)
    if (!leftFrozen) {
      const standSpeedFactor = this.leftPaddle.stand === 'crazy_diamond' ? 0.9 : 1;
      const speedMult = (this.timeStopOwner === 'left' ? 1.15 : 1) * standSpeedFactor;
      let moveY = 0;
      if (this.mode === '1P_CPU') {
        if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) moveY -= 1;
        if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) moveY += 1;
      } else {
        if (this.heldKeys.has('KeyW')) moveY -= 1;
        if (this.heldKeys.has('KeyS')) moveY += 1;
      }
      this.leftPaddle.vy = moveY * PADDLE_SPEED * speedMult;
      this.leftPaddle.y = this.clamp(
        this.leftPaddle.y + this.leftPaddle.vy * dt,
        14,
        WORLD_H - PADDLE_H - 14
      );
    } else {
      this.leftPaddle.vy = 0;
    }

    if (!rightFrozen) {
      const standSpeedFactor = this.rightPaddle.stand === 'crazy_diamond' ? 0.9 : 1;
      const speedMult = (this.timeStopOwner === 'right' ? 1.15 : 1) * standSpeedFactor;
      if (this.mode === '2P_LOCAL') {
        let moveY = 0;
        if (this.heldKeys.has('ArrowUp')) moveY -= 1;
        if (this.heldKeys.has('ArrowDown')) moveY += 1;
        this.rightPaddle.vy = moveY * PADDLE_SPEED * speedMult;
        this.rightPaddle.y = this.clamp(
          this.rightPaddle.y + this.rightPaddle.vy * dt,
          14,
          WORLD_H - PADDLE_H - 14
        );
      } else {
        this.updateCpuAI(dt, speedMult);
      }
    } else {
      this.rightPaddle.vy = 0;
    }

    // During Time Stop, ball stays frozen, but the time-stopper can hit it to store momentum!
    if (this.timeStopRemaining > 0 && this.timeStopOwner) {
      const activePaddle = this.timeStopOwner === 'left' ? this.leftPaddle : this.rightPaddle;
      if (this.checkPaddleBallOverlap(activePaddle)) {
        const paddleCenter = activePaddle.y + PADDLE_H / 2;
        const norm = this.clamp((this.ball.y - paddleCenter) / (PADDLE_H / 2), -1, 1);
        const dir = this.timeStopOwner === 'left' ? 1 : -1;
        const launchSpeed = Math.min(
          Math.max(Math.hypot(this.ball.vx, this.ball.vy) * 1.25, 760),
          MAX_BALL_SPEED
        );
        const angle = norm * (Math.PI / 3.2);
        this.ball.frozenStoredVel = {
          vx: Math.cos(angle) * launchSpeed * dir,
          vy: Math.sin(angle) * launchSpeed,
        };
        if (activePaddle.hitFlash <= 0) {
          activePaddle.hitFlash = 0.2;
          arcadeAudio.playPaddleHit(1.5);
          this.spawnBurst(this.ball.x, this.ball.y, '#F59E0B', 10);
        }
      }
      this.syncHudPeriodically(dt);
      return;
    }

    // Serve pause countdown
    if (this.serveTimer > 0) {
      this.serveTimer -= dt;
      this.syncHudPeriodically(dt);
      return;
    }

    // Check King Crimson Auto-Block intercept before movement sub-steps
    this.checkKingCrimsonIntercept();

    // Update Ball Breaker boomerang / rival-return logic
    this.updateBallBreaker(dt);

    // High-precision rail homing for Tusk Act 4 when Crazy Diamond's barrier is active
    if (this.ball.isTuskShot && this.ball.tuskAimSide) {
      const targetShield = this.ball.tuskAimSide === 'left' ? this.leftShield : this.rightShield;
      const oppPaddle = this.ball.tuskAimSide === 'left' ? this.leftPaddle : this.rightPaddle;
      const movingTowardTarget =
        (this.ball.tuskAimSide === 'right' && this.ball.vx > 0) ||
        (this.ball.tuskAimSide === 'left' && this.ball.vx < 0);

      if (targetShield !== null && movingTowardTarget) {
        const oppCenter = oppPaddle.y + PADDLE_H / 2;
        const paddleBlocking = Math.abs(this.ball.y - oppCenter) < PADDLE_H * 0.95;

        let rawTargetY = this.ball.y;
        if (paddleBlocking) {
          const topSpace = oppPaddle.y - targetShield.y;
          const bottomSpace = targetShield.y + targetShield.h - (oppPaddle.y + PADDLE_H);
          const goUp = topSpace >= bottomSpace;
          rawTargetY = goUp
            ? targetShield.y + Math.max(32, topSpace * 0.55)
            : targetShield.y + targetShield.h - Math.max(32, bottomSpace * 0.55);
        }
        const targetY = this.clamp(rawTargetY, targetShield.y + 32, targetShield.y + targetShield.h - 32);

        const refX = paddleBlocking ? oppPaddle.x + PADDLE_W / 2 : targetShield.x;
        const dx = Math.max(32, Math.abs(refX - this.ball.x));
        const currentSpeed = Math.hypot(this.ball.vx, this.ball.vy);
        const desiredAngle = Math.atan2(targetY - this.ball.y, dx);
        const clampedAngle = this.clamp(desiredAngle, -0.42, 0.42);
        const targetVy = Math.sin(clampedAngle) * currentSpeed;
        this.ball.vy += (targetVy - this.ball.vy) * Math.min(1, dt * 20);

        const dirX = Math.sign(this.ball.vx) || 1;
        const clampedVy = this.clamp(this.ball.vy, -currentSpeed * 0.42, currentSpeed * 0.42);
        this.ball.vy = clampedVy;
        this.ball.vx = Math.sqrt(Math.max(0, currentSpeed * currentSpeed - clampedVy * clampedVy)) * dirX;
      }
    }

    // Sub-stepped Ball Physics (prevents high-speed tunneling for Tusk Act 4 / Star Platinum)
    const speed = Math.hypot(this.ball.vx, this.ball.vy);
    const subSteps = Math.max(1, Math.ceil((speed * dt) / 6));
    const subDt = dt / subSteps;

    for (let step = 0; step < subSteps; step++) {
      this.ball.x += this.ball.vx * subDt;
      this.ball.y += this.ball.vy * subDt;

      // Top & Bottom Wall Bounce
      if (this.ball.y - BALL_RADIUS <= 14) {
        this.ball.y = 14 + BALL_RADIUS;
        this.ball.vy = Math.abs(this.ball.vy);
        arcadeAudio.playWallHit();
        this.spawnBurst(this.ball.x, 14, this.ball.accentColor, 6);
      } else if (this.ball.y + BALL_RADIUS >= WORLD_H - 14) {
        this.ball.y = WORLD_H - 14 - BALL_RADIUS;
        this.ball.vy = -Math.abs(this.ball.vy);
        arcadeAudio.playWallHit();
        this.spawnBurst(this.ball.x, WORLD_H - 14, this.ball.accentColor, 6);
      }

      // Star Platinum mid-flight deflection ("desviación")
      if (this.ball.starDeflect && !this.ball.starDeflect.triggered) {
        const sd = this.ball.starDeflect;
        const crossed =
          (sd.owner === 'left' && this.ball.vx > 0 && this.ball.x >= sd.triggerX) ||
          (sd.owner === 'right' && this.ball.vx < 0 && this.ball.x <= sd.triggerX);
        if (crossed) {
          sd.triggered = true;
          const oppPaddle = sd.owner === 'left' ? this.rightPaddle : this.leftPaddle;
          const oppCenter = oppPaddle.y + PADDLE_H / 2;
          // Deflect sharply away from where the opponent currently sits (readable angle)
          const deflectDir = oppCenter > WORLD_H / 2 ? -1 : 1;
          const currentSpeed = Math.hypot(this.ball.vx, this.ball.vy);
          const deflectAngle = deflectDir * (0.36 + Math.random() * 0.12);
          const dirX = Math.sign(this.ball.vx) || 1;
          this.ball.vx = Math.cos(deflectAngle) * currentSpeed * dirX;
          this.ball.vy = Math.sin(deflectAngle) * currentSpeed;
          this.shakeMagnitude = Math.max(this.shakeMagnitude, 8);
          arcadeAudio.playSpinSnap();
          this.rings.push({
            x: this.ball.x,
            y: this.ball.y,
            radius: 10,
            maxRadius: 95,
            life: 0.28,
            maxLife: 0.28,
            color: '#FBBF24',
            lineWidth: 4,
          });
          this.spawnBurst(this.ball.x, this.ball.y, '#8B5CF6', 18);
          this.spawnBurst(this.ball.x, this.ball.y, '#FBBF24', 10);
        }
      }

      // Paddle Collisions
      if (this.ball.vx < 0 && this.checkPaddleBallOverlap(this.leftPaddle)) {
        this.handlePaddleImpact('left', this.leftPaddle);
        break;
      }
      if (this.ball.vx > 0 && this.checkPaddleBallOverlap(this.rightPaddle)) {
        this.handlePaddleImpact('right', this.rightPaddle);
        break;
      }

      // Crazy Diamond Reinforcement Shield Collisions
      if (this.ball.vx < 0 && this.leftShield && this.checkShieldOverlap(this.leftShield)) {
        if (this.handleShieldImpact(this.leftShield)) break;
      }
      if (this.ball.vx > 0 && this.rightShield && this.checkShieldOverlap(this.rightShield)) {
        if (this.handleShieldImpact(this.rightShield)) break;
      }

      // Goal Scoring
      if (this.ball.x + BALL_RADIUS < 0) {
        this.handleScore('right');
        break;
      }
      if (this.ball.x - BALL_RADIUS > WORLD_W) {
        this.handleScore('left');
        break;
      }
    }

    // Update Ball Trail
    this.ball.trail.push({x: this.ball.x, y: this.ball.y, color: this.ball.accentColor});
    const maxTrail = this.ball.isTuskShot || this.ball.isStarShot ? 24 : 14;
    while (this.ball.trail.length > maxTrail) {
      this.ball.trail.shift();
    }

    this.syncHudPeriodically(dt);
  }

  private tickPaddleTimers(paddle: PaddleState, dt: number): void {
    paddle.cooldown = Math.max(0, paddle.cooldown - dt);
    paddle.hitFlash = Math.max(0, paddle.hitFlash - dt * 5);
    paddle.squash = Math.max(0, paddle.squash - dt * 6);
    paddle.starCharge = Math.max(0, paddle.starCharge - dt);
    paddle.tuskCharge = Math.max(0, paddle.tuskCharge - dt);
    paddle.kingCrimsonTimer = Math.max(0, paddle.kingCrimsonTimer - dt);
  }

  private updateCpuAI(dt: number, speedMult: number): void {
    this.cpuOffsetTimer -= dt;
    if (this.cpuOffsetTimer <= 0) {
      this.cpuOffsetTimer = 0.55 + Math.random() * 0.6;
      this.cpuReactionOffset = (Math.random() - 0.5) * 76;
    }

    const paddleCenter = this.rightPaddle.y + PADDLE_H / 2;
    let targetY = WORLD_H / 2;

    if (this.ball.vx > 0 && this.ball.x > WORLD_W * 0.25) {
      targetY = this.ball.y + this.cpuReactionOffset;
    } else {
      targetY = WORLD_H / 2 + (this.ball.y - WORLD_H / 2) * 0.28;
    }

    const diff = targetY - paddleCenter;
    const deadzone = 16;
    let dir = 0;
    if (Math.abs(diff) > deadzone) {
      dir = Math.sign(diff);
    }

    // Fair, beatable CPU movement speed
    const cpuMaxSpeed = PADDLE_SPEED * 0.72 * speedMult;
    this.rightPaddle.vy = dir * cpuMaxSpeed;
    this.rightPaddle.y = this.clamp(
      this.rightPaddle.y + this.rightPaddle.vy * dt,
      14,
      WORLD_H - PADDLE_H - 14
    );

    // CPU Ability Triggers (relaxed buffer)
    this.cpuAbilityCooldownBuffer -= dt;
    if (this.rightPaddle.cooldown <= 0 && this.cpuAbilityCooldownBuffer <= 0 && this.serveTimer <= 0) {
      const stand = this.rightPaddle.stand;
      let shouldUse = false;

      if (stand === 'crazy_diamond' && !this.rightShield && this.ball.vx > 0 && this.ball.x > WORLD_W * 0.5) {
        shouldUse = true;
      } else if (stand === 'king_crimson' && this.ball.vx > 0) {
        if (this.ball.ballBreakerSource === 'left' && this.ball.x > WORLD_W * 0.45) {
          if (Math.random() < 0.55) {
            shouldUse = true;
          } else {
            this.cpuAbilityCooldownBuffer = 1.6;
          }
        } else if (this.ball.x > WORLD_W * 0.6) {
          shouldUse = true;
        }
      } else if (stand === 'the_world' && this.ball.x > WORLD_W * 0.4 && this.ball.x < WORLD_W * 0.85) {
        shouldUse = true;
      } else if (stand === 'ball_breaker' && this.ball.x < WORLD_W * 0.45) {
        shouldUse = true;
      } else if ((stand === 'star_platinum' || stand === 'tusk_act_4') && this.ball.vx > 0 && this.ball.x > WORLD_W * 0.7) {
        shouldUse = true;
      }

      if (shouldUse) {
        this.tryActivateAbility('right');
        this.cpuAbilityCooldownBuffer = 4.0;
      }
    }
  }

  private checkPaddleBallOverlap(paddle: PaddleState): boolean {
    const closestX = this.clamp(this.ball.x, paddle.x, paddle.x + PADDLE_W);
    const closestY = this.clamp(this.ball.y, paddle.y, paddle.y + PADDLE_H);
    const dx = this.ball.x - closestX;
    const dy = this.ball.y - closestY;
    return dx * dx + dy * dy <= BALL_RADIUS * BALL_RADIUS;
  }

  private checkShieldOverlap(shield: ShieldWall): boolean {
    const closestX = this.clamp(this.ball.x, shield.x, shield.x + shield.w);
    const closestY = this.clamp(this.ball.y, shield.y, shield.y + shield.h);
    const dx = this.ball.x - closestX;
    const dy = this.ball.y - closestY;
    return dx * dx + dy * dy <= BALL_RADIUS * BALL_RADIUS;
  }

  private handlePaddleImpact(side: PlayerSide, paddle: PaddleState): void {
    const dir: 1 | -1 = side === 'left' ? 1 : -1;
    this.ball.x = side === 'left' ? paddle.x + PADDLE_W + BALL_RADIUS + 1 : paddle.x - BALL_RADIUS - 1;

    paddle.hitFlash = 1;
    paddle.squash = 1;
    this.currentRally += 1;
    if (this.currentRally > this.longestRally) {
      this.longestRally = this.currentRally;
    }

    const paddleCenter = paddle.y + PADDLE_H / 2;
    const relY = this.clamp((this.ball.y - paddleCenter) / (PADDLE_H / 2), -1, 1);

    // Check armed Tusk Act 4 straight shot
    if (paddle.tuskCharge > 0) {
      paddle.tuskCharge = 0;
      this.applyTuskShot(side, dir);
      return;
    }

    // Check armed Star Platinum super strike with deflection
    if (paddle.starCharge > 0) {
      paddle.starCharge = 0;
      this.applyStarPlatinumShot(side, dir, relY);
      return;
    }

    // Normal Pong bounce with smooth speed ramp
    this.ball.isTuskShot = false;
    this.ball.isStarShot = false;
    this.ball.tuskAimSide = null;
    this.ball.starDeflect = null;

    const currentSpeed = Math.hypot(this.ball.vx, this.ball.vy);
    const nextSpeed = Math.min(Math.max(currentSpeed * 1.045, BASE_BALL_SPEED), 940);
    const bounceAngle = relY * (Math.PI / 3.4);

    this.ball.vx = Math.cos(bounceAngle) * nextSpeed * dir;
    this.ball.vy = Math.sin(bounceAngle) * nextSpeed + paddle.vy * 0.14;
    this.ball.accentColor = STAND_BY_ID[paddle.stand].primaryColor;

    arcadeAudio.playPaddleHit(nextSpeed / BASE_BALL_SPEED);
    this.spawnBurst(this.ball.x, this.ball.y, this.ball.accentColor, 10);

    // Handle Ball Breaker boomerang tracking when paddle hits the ball
    if (this.ball.ballBreaker && this.ball.ballBreaker.bouncesLeft > 0) {
      this.ball.ballBreaker.pendingSnap = true;
      this.ball.ballBreaker.snapDelay = 0.38;
    } else {
      this.ball.ballBreakerSource = null;
    }
  }

  private applyStarPlatinumShot(side: PlayerSide, dir: 1 | -1, relY: number): void {
    const strikeSpeed = Math.min(Math.max(Math.hypot(this.ball.vx, this.ball.vy) * 1.18, 680), 820);
    const initialAngle = relY * 0.28;
    this.ball.vx = Math.cos(initialAngle) * strikeSpeed * dir;
    this.ball.vy = Math.sin(initialAngle) * strikeSpeed;
    this.ball.isStarShot = true;
    this.ball.isTuskShot = false;
    this.ball.ballBreaker = null;
    this.ball.ballBreakerSource = null;
    this.ball.accentColor = '#8B5CF6';
    this.ball.starDeflect = {
      owner: side,
      triggerX: side === 'left' ? WORLD_W * 0.44 : WORLD_W * 0.56,
      triggered: false,
    };

    this.hitstopTimer = 0.04;
    this.shakeMagnitude = Math.max(this.shakeMagnitude, 9);
    this.speedLinesLife = 0.36;
    this.speedLinesColor = '#8B5CF6';

    this.rings.push({
      x: this.ball.x,
      y: this.ball.y,
      radius: 14,
      maxRadius: 120,
      life: 0.3,
      maxLife: 0.3,
      color: '#8B5CF6',
      lineWidth: 5,
    });
    this.spawnBurst(this.ball.x, this.ball.y, '#8B5CF6', 20);
    this.spawnBurst(this.ball.x, this.ball.y, '#FBBF24', 10);
    arcadeAudio.playStandActivation('star_platinum');
  }

  private applyTuskShot(side: PlayerSide, dir: 1 | -1): void {
    const oppShield = side === 'left' ? this.rightShield : this.leftShield;
    const oppPaddle = side === 'left' ? this.rightPaddle : this.leftPaddle;

    let launchAngle = 0;
    const aimedAtShield = oppShield !== null;

    if (oppShield !== null) {
      const oppCenter = oppPaddle.y + PADDLE_H / 2;
      const paddleBlocking = Math.abs(this.ball.y - oppCenter) < PADDLE_H * 0.9;
      let rawTargetY = this.ball.y;
      if (paddleBlocking) {
        const topSpace = oppPaddle.y - oppShield.y;
        const bottomSpace = oppShield.y + oppShield.h - (oppPaddle.y + PADDLE_H);
        const goUp = topSpace >= bottomSpace;
        rawTargetY = goUp
          ? oppShield.y + Math.max(32, topSpace * 0.55)
          : oppShield.y + oppShield.h - Math.max(32, bottomSpace * 0.55);
      }
      const targetY = this.clamp(rawTargetY, oppShield.y + 32, oppShield.y + oppShield.h - 32);
      const refX = paddleBlocking ? oppPaddle.x + PADDLE_W / 2 : oppShield.x;
      const dx = Math.max(40, Math.abs(refX - this.ball.x));
      launchAngle = this.clamp(Math.atan2(targetY - this.ball.y, dx), -0.34, 0.34);
    }

    const tuskSpeed = aimedAtShield ? 3250 : 1580;
    this.ball.vx = Math.cos(launchAngle) * tuskSpeed * dir;
    this.ball.vy = Math.sin(launchAngle) * tuskSpeed;
    this.ball.isTuskShot = true;
    this.ball.isStarShot = false;
    this.ball.starDeflect = null;
    this.ball.ballBreaker = null;
    this.ball.ballBreakerSource = null;
    this.ball.tuskAimSide = oppShield !== null ? (side === 'left' ? 'right' : 'left') : null;
    this.ball.accentColor = '#EC4899';

    this.hitstopTimer = aimedAtShield ? 0.07 : 0.06;
    this.shakeMagnitude = Math.max(this.shakeMagnitude, aimedAtShield ? 18 : 14);
    this.speedLinesLife = aimedAtShield ? 0.58 : 0.5;
    this.speedLinesColor = '#EC4899';

    const paddle = side === 'left' ? this.leftPaddle : this.rightPaddle;
    const fromX = side === 'left' ? paddle.x + PADDLE_W : paddle.x;
    const toX = side === 'left' ? WORLD_W : 0;
    const toY = this.clamp(
      this.ball.y + Math.tan(launchAngle) * Math.abs(toX - fromX),
      14,
      WORLD_H - 14
    );

    this.beams.push({
      fromY: this.ball.y,
      toY,
      fromX,
      toX,
      life: aimedAtShield ? 0.5 : 0.42,
      maxLife: aimedAtShield ? 0.5 : 0.42,
      colorA: '#EC4899',
      colorB: aimedAtShield ? '#FDE047' : '#38BDF8',
    });
    this.rings.push({
      x: this.ball.x,
      y: this.ball.y,
      radius: 12,
      maxRadius: aimedAtShield ? 165 : 130,
      life: 0.32,
      maxLife: 0.32,
      color: '#38BDF8',
      lineWidth: 5,
    });
    this.spawnBurst(this.ball.x, this.ball.y, '#EC4899', aimedAtShield ? 34 : 26);
    this.spawnBurst(this.ball.x, this.ball.y, '#38BDF8', aimedAtShield ? 20 : 14);
    arcadeAudio.playStandActivation('tusk_act_4');
  }

  private handleShieldImpact(shield: ShieldWall): boolean {
    // Secret: Tusk Act 4's Infinite Rotation shatters Crazy Diamond's barrier and pierces through
    if (this.ball.isTuskShot) {
      this.shatterShield(shield);
      if (shield.side === 'left') {
        this.leftShield = null;
      } else {
        this.rightShield = null;
      }
      this.hitstopTimer = 0.065;
      this.shakeMagnitude = Math.max(this.shakeMagnitude, 18);
      this.speedLinesLife = 0.45;
      this.speedLinesColor = '#EC4899';
      this.rings.push({
        x: this.ball.x,
        y: this.ball.y,
        radius: 16,
        maxRadius: 190,
        life: 0.4,
        maxLife: 0.4,
        color: '#EC4899',
        lineWidth: 6,
      });
      this.spawnBurst(this.ball.x, this.ball.y, '#EC4899', 26);
      this.spawnBurst(this.ball.x, this.ball.y, '#FDE047', 16);
      arcadeAudio.playShieldHit(true);
      this.emitHudSnapshot();
      return false;
    }

    const dir: 1 | -1 = shield.side === 'left' ? 1 : -1;
    this.ball.x = shield.side === 'left' ? shield.x + shield.w + BALL_RADIUS + 1 : shield.x - BALL_RADIUS - 1;

    const currentSpeed = Math.max(Math.hypot(this.ball.vx, this.ball.vy), BASE_BALL_SPEED * 1.05);
    const relY = this.clamp((this.ball.y - WORLD_H / 2) / (WORLD_H / 2), -1, 1);
    const angle = relY * 0.45 + (Math.random() - 0.5) * 0.12;
    this.ball.vx = Math.cos(angle) * currentSpeed * dir;
    this.ball.vy = Math.sin(angle) * currentSpeed;
    this.ball.isTuskShot = false;
    this.ball.isStarShot = false;
    this.ball.starDeflect = null;
    if (!this.ball.ballBreaker) {
      this.ball.ballBreakerSource = null;
    }
    this.ball.accentColor = '#06B6D4';

    shield.hitsLeft -= 1;
    shield.flash = 1;
    this.shakeMagnitude = Math.max(this.shakeMagnitude, 7);

    const shattered = shield.hitsLeft <= 0;
    arcadeAudio.playShieldHit(shattered);
    this.spawnBurst(this.ball.x, this.ball.y, '#06B6D4', 16);
    this.spawnBurst(this.ball.x, this.ball.y, '#FB7185', 10);

    if (shattered) {
      this.shatterShield(shield);
      if (shield.side === 'left') {
        this.leftShield = null;
      } else {
        this.rightShield = null;
      }
    }
    this.emitHudSnapshot();
    return true;
  }

  private shatterShield(shield: ShieldWall): void {
    for (let i = 0; i < 28; i++) {
      const py = shield.y + Math.random() * shield.h;
      this.particles.push({
        x: shield.x + shield.w / 2,
        y: py,
        vx: (Math.random() - 0.5) * 320,
        vy: (Math.random() - 0.5) * 280,
        life: 0.65,
        maxLife: 0.65,
        size: 5 + Math.random() * 7,
        color: i % 2 === 0 ? '#06B6D4' : '#FB7185',
        shape: 'shard',
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
      });
    }
  }

  private checkKingCrimsonIntercept(): void {
    // Check Left King Crimson
    if (
      this.leftPaddle.kingCrimsonTimer > 0 &&
      this.ball.vx < 0 &&
      this.ball.x <= LEFT_PADDLE_X + PADDLE_W + 200 &&
      this.ball.x >= LEFT_PADDLE_X
    ) {
      this.executeKingCrimsonBlock('left', this.leftPaddle);
      return;
    }

    // Check Right King Crimson
    if (
      this.rightPaddle.kingCrimsonTimer > 0 &&
      this.ball.vx > 0 &&
      this.ball.x >= RIGHT_PADDLE_X - 200 &&
      this.ball.x <= RIGHT_PADDLE_X + PADDLE_W
    ) {
      this.executeKingCrimsonBlock('right', this.rightPaddle);
    }
  }

  private executeKingCrimsonBlock(side: PlayerSide, paddle: PaddleState): void {
    const isBlockingBallBreaker =
      this.ball.ballBreakerSource !== null && this.ball.ballBreakerSource !== side;

    if (isBlockingBallBreaker) {
      if (this.ball.ballBreaker && this.ball.ballBreaker.bouncesLeft > 0) {
        paddle.kingCrimsonTimer = Math.max(paddle.kingCrimsonTimer, 2.5);
      } else {
        paddle.kingCrimsonTimer = 0;
        this.ball.ballBreakerSource = null;
      }
    } else {
      paddle.kingCrimsonTimer = 0;
    }

    const oldY = paddle.y;
    const targetY = this.clamp(this.ball.y - PADDLE_H / 2, 14, WORLD_H - PADDLE_H - 14);
    paddle.y = targetY;
    paddle.hitFlash = 1;
    paddle.squash = 1;

    const dir: 1 | -1 = side === 'left' ? 1 : -1;
    const goalX = side === 'left' ? 0 : WORLD_W;

    // Ghost trajectory of the erased time
    this.ghostLines.push({
      x1: this.ball.x,
      y1: this.ball.y,
      x2: goalX,
      y2: this.clamp(this.ball.y + (this.ball.vy / (Math.abs(this.ball.vx) || 1)) * Math.abs(goalX - this.ball.x), 20, WORLD_H - 20),
      life: 0.55,
      maxLife: 0.55,
      color: '#E11D48',
    });

    // Snap ball cleanly from paddle
    this.ball.x = side === 'left' ? paddle.x + PADDLE_W + BALL_RADIUS + 2 : paddle.x - BALL_RADIUS - 2;
    const speed = Math.min(Math.max(Math.hypot(this.ball.vx, this.ball.vy) * 1.18, 660), 1020);
    const oppPaddle = side === 'left' ? this.rightPaddle : this.leftPaddle;
    const aimSign = oppPaddle.y + PADDLE_H / 2 > WORLD_H / 2 ? -1 : 1;
    const angle = aimSign * (0.3 + Math.random() * 0.25);

    this.ball.vx = Math.cos(angle) * speed * dir;
    this.ball.vy = Math.sin(angle) * speed;
    this.ball.isTuskShot = false;
    this.ball.isStarShot = false;
    this.ball.starDeflect = null;
    this.ball.accentColor = '#E11D48';

    if (this.ball.ballBreaker && this.ball.ballBreaker.bouncesLeft > 0) {
      this.ball.ballBreaker.pendingSnap = true;
      this.ball.ballBreaker.snapDelay = 0.38;
    }

    this.currentRally += 1;
    if (this.currentRally > this.longestRally) this.longestRally = this.currentRally;

    // Crimson Time-Erase FX
    this.hitstopTimer = 0.045;
    this.shakeMagnitude = Math.max(this.shakeMagnitude, 11);
    this.crimsonFlashLife = 0.35;
    this.speedLinesLife = 0.38;
    this.speedLinesColor = '#E11D48';

    this.spawnBurst(paddle.x + PADDLE_W / 2, oldY + PADDLE_H / 2, '#E11D48', 14);
    this.spawnBurst(this.ball.x, this.ball.y, '#F8FAFC', 14);
    this.rings.push({
      x: this.ball.x,
      y: this.ball.y,
      radius: 12,
      maxRadius: 150,
      life: 0.36,
      maxLife: 0.36,
      color: '#E11D48',
      lineWidth: 5,
    });
    this.triggerCallout(side, 'エピタフ!', 'TIME ERASED!', '#E11D48', '#F8FAFC');
    arcadeAudio.playStandActivation('king_crimson');
  }

  private updateBallBreaker(dt: number): void {
    const bb = this.ball.ballBreaker;
    if (!bb || bb.bouncesLeft <= 0) {
      if (bb && bb.bouncesLeft <= 0) {
        this.ball.ballBreaker = null;
      }
      return;
    }

    if (!bb.pendingSnap) {
      // Check if ball is heading wrong way and needs boomerang snap (longer delay so both players can react)
      if (bb.mode === 'TO_RIVAL') {
        const goingAwayFromRival =
          (bb.owner === 'left' && this.ball.vx < 0 && this.ball.x > WORLD_W * 0.5) ||
          (bb.owner === 'right' && this.ball.vx > 0 && this.ball.x < WORLD_W * 0.5);
        if (goingAwayFromRival) {
          bb.pendingSnap = true;
          bb.snapDelay = 0.36;
        }
      } else {
        // TO_CASTER boomerang on caster's half
        const goingAwayFromCaster =
          (bb.owner === 'left' && this.ball.vx > 0 && this.ball.x < WORLD_W * 0.48) ||
          (bb.owner === 'right' && this.ball.vx < 0 && this.ball.x > WORLD_W * 0.52);
        if (goingAwayFromCaster) {
          bb.pendingSnap = true;
          bb.snapDelay = 0.38;
        }
      }
    }

    if (bb.pendingSnap) {
      bb.snapDelay -= dt;
      if (bb.snapDelay <= 0) {
        bb.pendingSnap = false;
        bb.bouncesLeft -= 1;

        const targetDir: 1 | -1 =
          bb.mode === 'TO_RIVAL'
            ? bb.owner === 'left'
              ? 1
              : -1
            : bb.owner === 'left'
            ? -1
            : 1;

        const speed = Math.min(Math.max(Math.hypot(this.ball.vx, this.ball.vy) * 0.85, 430), 610);
        const angleOffset = (Math.random() - 0.5) * 0.30;
        this.ball.vx = Math.cos(angleOffset) * speed * targetDir;
        this.ball.vy = Math.sin(angleOffset) * speed;
        this.ball.accentColor = '#10B981';

        arcadeAudio.playSpinSnap();
        this.shakeMagnitude = Math.max(this.shakeMagnitude, 5);
        this.rings.push({
          x: this.ball.x,
          y: this.ball.y,
          radius: 10,
          maxRadius: 90,
          life: 0.3,
          maxLife: 0.3,
          color: '#10B981',
          lineWidth: 4,
        });
        this.spawnBurst(this.ball.x, this.ball.y, '#10B981', 14);
        this.spawnBurst(this.ball.x, this.ball.y, '#FDE047', 8);

        if (bb.bouncesLeft <= 0) {
          this.ball.ballBreaker = null;
        }
      }
    }
  }

  public tryActivateAbility(side: PlayerSide): void {
    const paddle = side === 'left' ? this.leftPaddle : this.rightPaddle;
    if (paddle.cooldown > 0) return;
    // Cannot activate while frozen by opponent's The World
    if (this.timeStopRemaining > 0 && this.timeStopOwner !== side) return;

    const stand = paddle.stand;
    const char = STAND_BY_ID[stand];
    paddle.cooldown = char.cooldownSeconds;
    paddle.abilitiesUsed += 1;

    const dir: 1 | -1 = side === 'left' ? 1 : -1;
    const paddleCenterX = paddle.x + PADDLE_W / 2;
    const paddleCenterY = paddle.y + PADDLE_H / 2;

    this.triggerCallout(side, char.japaneseCallout, char.romajiCallout, char.primaryColor, char.secondaryColor);
    this.rings.push({
      x: paddleCenterX,
      y: paddleCenterY,
      radius: 16,
      maxRadius: 170,
      life: 0.38,
      maxLife: 0.38,
      color: char.primaryColor,
      lineWidth: 5,
    });
    this.spawnBurst(paddleCenterX, paddleCenterY, char.primaryColor, 18);

    if (stand === 'star_platinum') {
      const distX = side === 'left' ? this.ball.x - (paddle.x + PADDLE_W) : paddle.x - this.ball.x;
      const distY = Math.abs(this.ball.y - paddleCenterY);
      if (distX >= -20 && distX <= 175 && distY <= PADDLE_H * 0.95 && this.serveTimer <= 0) {
        const relY = this.clamp((this.ball.y - paddleCenterY) / (PADDLE_H / 2), -1, 1);
        this.applyStarPlatinumShot(side, dir, relY);
      } else {
        paddle.starCharge = 3.5;
        this.speedLinesLife = 0.3;
        this.speedLinesColor = char.primaryColor;
        arcadeAudio.playStandActivation('star_platinum');
      }
    } else if (stand === 'the_world') {
      this.timeStopRemaining = 3.0;
      this.timeStopOwner = side;
      this.timeStopWave = 0.05;
      this.shakeMagnitude = Math.max(this.shakeMagnitude, 12);
      this.speedLinesLife = 0.45;
      this.speedLinesColor = '#F59E0B';
      arcadeAudio.playStandActivation('the_world');
    } else if (stand === 'king_crimson') {
      paddle.kingCrimsonTimer = 7.0;
      this.crimsonFlashLife = 0.22;
      arcadeAudio.playStandActivation('king_crimson');
    } else if (stand === 'ball_breaker') {
      const onRivalSide = side === 'left' ? this.ball.x >= WORLD_W / 2 : this.ball.x <= WORLD_W / 2;
      this.ball.ballBreakerSource = side;
      this.ball.ballBreaker = {
        owner: side,
        mode: onRivalSide ? 'TO_RIVAL' : 'TO_CASTER',
        bouncesLeft: 3,
        totalBounces: 3,
        snapDelay: 0.04,
        pendingSnap: false,
      };
      // Trigger readable boomerang snap if direction opposes mode
      const shouldSnapNow = onRivalSide
        ? (side === 'left' && this.ball.vx < 0) || (side === 'right' && this.ball.vx > 0)
        : (side === 'left' && this.ball.vx > 0) || (side === 'right' && this.ball.vx < 0);
      if (shouldSnapNow && this.serveTimer <= 0) {
        this.ball.ballBreaker.pendingSnap = true;
        this.ball.ballBreaker.snapDelay = 0.22;
      }
      this.speedLinesLife = 0.35;
      this.speedLinesColor = '#10B981';
      arcadeAudio.playStandActivation('ball_breaker');
    } else if (stand === 'tusk_act_4') {
      const distX = side === 'left' ? this.ball.x - (paddle.x + PADDLE_W) : paddle.x - this.ball.x;
      const distY = Math.abs(this.ball.y - paddleCenterY);
      if (distX >= -20 && distX <= 175 && distY <= PADDLE_H * 0.95 && this.serveTimer <= 0) {
        this.applyTuskShot(side, dir);
      } else {
        paddle.tuskCharge = 5.5;
        this.speedLinesLife = 0.3;
        this.speedLinesColor = '#EC4899';
        arcadeAudio.playStandActivation('tusk_act_4');
      }
    } else if (stand === 'crazy_diamond') {
      const shield: ShieldWall = {
        side,
        x: side === 'left' ? 28 : WORLD_W - 28 - 14,
        y: 26,
        w: 14,
        h: WORLD_H - 52,
        hitsLeft: 3,
        maxHits: 3,
        timeLeft: 15.0,
        maxTime: 15.0,
        flash: 1,
      };
      if (side === 'left') {
        this.leftShield = shield;
      } else {
        this.rightShield = shield;
      }
      this.speedLinesLife = 0.32;
      this.speedLinesColor = '#06B6D4';
      arcadeAudio.playStandActivation('crazy_diamond');
    }

    this.emitHudSnapshot();
  }

  private handleScore(scorer: PlayerSide): void {
    if (scorer === 'left') {
      this.leftScore += 1;
    } else {
      this.rightScore += 1;
    }

    arcadeAudio.playScore(scorer === 'left');
    this.shakeMagnitude = Math.max(this.shakeMagnitude, 10);
    const scoreColor =
      scorer === 'left'
        ? STAND_BY_ID[this.leftPaddle.stand].primaryColor
        : STAND_BY_ID[this.rightPaddle.stand].primaryColor;
    this.spawnBurst(scorer === 'left' ? WORLD_W - 10 : 10, this.ball.y, scoreColor, 24);

    if (this.leftScore >= this.targetScore || this.rightScore >= this.targetScore) {
      this.running = false;
      this.emitHudSnapshot();
      this.callbacks.onGameOver({
        winner: scorer,
        leftScore: this.leftScore,
        rightScore: this.rightScore,
        leftStand: this.leftPaddle.stand,
        rightStand: this.rightPaddle.stand,
        abilitiesUsedLeft: this.leftPaddle.abilitiesUsed,
        abilitiesUsedRight: this.rightPaddle.abilitiesUsed,
        longestRally: this.longestRally,
      });
      return;
    }

    // Serve toward the player who conceded
    this.serveDirection = scorer === 'left' ? 1 : -1;
    this.resetBallForServe(this.serveDirection);
    this.emitHudSnapshot();
  }

  private triggerCallout(
    side: PlayerSide,
    jp: string,
    romaji: string,
    color: string,
    secondaryColor: string
  ): void {
    this.callout = {
      jp,
      romaji,
      color,
      secondaryColor,
      side,
      life: 0.95,
      maxLife: 0.95,
    };
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 340;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.35 + Math.random() * 0.3,
        maxLife: 0.65,
        size: 3 + Math.random() * 4.5,
        color,
        shape: i % 3 === 0 ? 'spark' : 'circle',
        rotation: angle,
        vRot: (Math.random() - 0.5) * 6,
      });
    }
  }

  private updateVisualFX(dt: number): void {
    this.shakeMagnitude = Math.max(0, this.shakeMagnitude - dt * 28);
    this.speedLinesLife = Math.max(0, this.speedLinesLife - dt);
    this.crimsonFlashLife = Math.max(0, this.crimsonFlashLife - dt);

    if (this.callout) {
      this.callout.life -= dt;
      if (this.callout.life <= 0) this.callout = null;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.95;
      p.vy *= 0.95;
      p.rotation += p.vRot * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
      } else {
        const progress = 1 - r.life / r.maxLife;
        r.radius = 12 + (r.maxRadius - 12) * progress;
      }
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }

    for (let i = this.ghostLines.length - 1; i >= 0; i--) {
      this.ghostLines[i].life -= dt;
      if (this.ghostLines[i].life <= 0) this.ghostLines.splice(i, 1);
    }
  }

  private syncHudPeriodically(dt: number): void {
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private getActiveLabel(paddle: PaddleState): string | null {
    if (paddle.starCharge > 0) return 'ORA CARGADO';
    if (paddle.tuskCharge > 0) return 'ACT 4 CARGADO';
    if (paddle.kingCrimsonTimer > 0) return 'EPITAPH ACTIVO';
    return null;
  }

  private emitHudSnapshot(): void {
    this.callbacks.onHudUpdate({
      leftScore: this.leftScore,
      rightScore: this.rightScore,
      leftCooldown: this.leftPaddle.cooldown,
      rightCooldown: this.rightPaddle.cooldown,
      leftActiveLabel: this.getActiveLabel(this.leftPaddle),
      rightActiveLabel: this.getActiveLabel(this.rightPaddle),
      leftShieldHits: this.leftShield ? this.leftShield.hitsLeft : 0,
      leftShieldTime: this.leftShield ? this.leftShield.timeLeft : 0,
      rightShieldHits: this.rightShield ? this.rightShield.hitsLeft : 0,
      rightShieldTime: this.rightShield ? this.rightShield.timeLeft : 0,
      timeStopRemaining: this.timeStopRemaining,
      timeStopOwner: this.timeStopOwner,
    });
  }

  // =========================================================================
  // RENDERER
  // =========================================================================

  private render(): void {
    const ctx = this.ctx;
    const scaleX = this.canvas.width / WORLD_W;
    const scaleY = this.canvas.height / WORLD_H;

    ctx.save();
    ctx.scale(scaleX, scaleY);

    // Camera Shake
    if (this.shakeMagnitude > 0.2) {
      const sx = (Math.random() - 0.5) * this.shakeMagnitude * 2;
      const sy = (Math.random() - 0.5) * this.shakeMagnitude * 2;
      ctx.translate(sx, sy);
    }

    // 1. Arena Background (Deep Sumi-Ink Canvas)
    ctx.fillStyle = '#0B0D14';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Subtle geometric manga court grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 80; x < WORLD_W; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 14);
      ctx.lineTo(x, WORLD_H - 14);
      ctx.stroke();
    }
    for (let y = 90; y < WORLD_H; y += 90) {
      ctx.beginPath();
      ctx.moveTo(14, y);
      ctx.lineTo(WORLD_W - 14, y);
      ctx.stroke();
    }

    // Time-Stop Golden/Monochrome Visual Atmosphere
    if (this.timeStopRemaining > 0) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Golden clockwork radial tick ring at center
      const cx = WORLD_W / 2;
      const cy = WORLD_H / 2;
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 190, 0, Math.PI * 2);
      ctx.stroke();

      // Remaining time arc
      const frac = this.timeStopRemaining / 3.0;
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, 190, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      ctx.stroke();

      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * 172, cy + Math.sin(ang) * 172);
        ctx.lineTo(cx + Math.cos(ang) * 188, cy + Math.sin(ang) * 188);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Crimson Time-Erase Flash
    if (this.crimsonFlashLife > 0) {
      const alpha = (this.crimsonFlashLife / 0.35) * 0.28;
      ctx.fillStyle = `rgba(225, 29, 72, ${alpha})`;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }

    // Court Borders & Center Line
    ctx.strokeStyle = '#262E45';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, WORLD_W - 24, WORLD_H - 24);

    ctx.save();
    ctx.setLineDash([16, 16]);
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.22)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(WORLD_W / 2, 16);
    ctx.lineTo(WORLD_W / 2, WORLD_H - 16);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(241, 245, 249, 0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(WORLD_W / 2, WORLD_H / 2, 84, 0, Math.PI * 2);
    ctx.stroke();

    // Speedlines Effect (Anime Impact)
    if (this.speedLinesLife > 0) {
      this.renderSpeedLines(ctx, this.speedLinesColor, this.speedLinesLife / 0.45);
    }

    // Tusk Act 4 Laser Rail Beams
    for (const beam of this.beams) {
      const alpha = beam.life / beam.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      const grad = ctx.createLinearGradient(beam.fromX, beam.fromY, beam.toX, beam.toY);
      grad.addColorStop(0, beam.colorA);
      grad.addColorStop(0.5, beam.colorB);
      grad.addColorStop(1, 'transparent');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 18 * alpha;
      ctx.beginPath();
      ctx.moveTo(beam.fromX, beam.fromY);
      ctx.lineTo(beam.toX, beam.toY);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 4 * alpha;
      ctx.beginPath();
      ctx.moveTo(beam.fromX, beam.fromY);
      ctx.lineTo(beam.toX, beam.toY);
      ctx.stroke();
      ctx.restore();
    }

    // King Crimson Ghost Trajectory Lines
    for (const gl of this.ghostLines) {
      const alpha = gl.life / gl.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = gl.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(gl.x1, gl.y1);
      ctx.lineTo(gl.x2, gl.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Crazy Diamond Shields
    if (this.leftShield) this.renderShield(ctx, this.leftShield);
    if (this.rightShield) this.renderShield(ctx, this.rightShield);

    // Paddles (Character Bars)
    this.renderPaddle(ctx, 'left', this.leftPaddle);
    this.renderPaddle(ctx, 'right', this.rightPaddle);

    // Ball Trail & Ball
    this.renderBall(ctx);

    // Shock Rings
    for (const ring of this.rings) {
      const alpha = ring.life / ring.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.lineWidth * alpha;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'shard') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.65, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.65, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(-p.size, -1.5, p.size * 2, 3);
      }
      ctx.restore();
    }

    // Manga Stand Callout Banner (non-blocking visual flair)
    if (this.callout) {
      this.renderCallout(ctx, this.callout);
    }

    ctx.restore();
  }

  private renderPaddle(ctx: CanvasRenderingContext2D, side: PlayerSide, paddle: PaddleState): void {
    const char = STAND_BY_ID[paddle.stand];
    const isArmed = paddle.starCharge > 0 || paddle.tuskCharge > 0 || paddle.kingCrimsonTimer > 0;
    const isFrozen = this.timeStopRemaining > 0 && this.timeStopOwner !== side;

    ctx.save();
    const squashOffset = paddle.squash * 4;
    const drawX = paddle.x - squashOffset / 2;
    const drawW = PADDLE_W + squashOffset;
    const drawY = paddle.y + squashOffset / 2;
    const drawH = PADDLE_H - squashOffset;

    // Aura glow when ability is armed or on hit flash
    if (isArmed || paddle.hitFlash > 0.1) {
      ctx.shadowColor = char.primaryColor;
      ctx.shadowBlur = isArmed ? 28 : 18;
    } else {
      ctx.shadowColor = char.primaryColor;
      ctx.shadowBlur = 10;
    }

    // Armed aura outline
    if (isArmed) {
      const pulse = 3 + Math.sin(performance.now() * 0.02) * 2;
      ctx.strokeStyle = char.secondaryColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(drawX - pulse, drawY - pulse, drawW + pulse * 2, drawH + pulse * 2, 8);
      ctx.stroke();
    }

    // Main Character Bar Body
    ctx.fillStyle = isFrozen ? '#64748B' : paddle.hitFlash > 0.35 ? '#FFFFFF' : char.primaryColor;
    ctx.beginPath();
    ctx.roundRect(drawX, drawY, drawW, drawH, 6);
    ctx.fill();

    // Crisp Manga Inner Trim Stripe (character secondary color)
    ctx.shadowBlur = 0;
    ctx.fillStyle = isFrozen ? '#94A3B8' : char.secondaryColor;
    const stripeX = side === 'left' ? drawX + drawW - 5 : drawX + 2;
    ctx.fillRect(stripeX, drawY + 10, 3, drawH - 20);

    // Subtle crisp ink border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(drawX, drawY, drawW, drawH, 6);
    ctx.stroke();

    ctx.restore();
  }

  private renderShield(ctx: CanvasRenderingContext2D, shield: ShieldWall): void {
    ctx.save();
    const alpha = Math.min(1, 0.45 + (shield.hitsLeft / shield.maxHits) * 0.45);
    ctx.shadowColor = '#06B6D4';
    ctx.shadowBlur = shield.flash > 0.2 ? 26 : 14;

    ctx.fillStyle =
      shield.flash > 0.2
        ? 'rgba(255, 255, 255, 0.9)'
        : `rgba(6, 182, 212, ${alpha})`;
    ctx.beginPath();
    ctx.roundRect(shield.x, shield.y, shield.w, shield.h, 4);
    ctx.fill();

    // Crystal facet lines
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#FB7185';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(shield.x, shield.y, shield.w, shield.h, 4);
    ctx.stroke();

    // Visible damage fractures when hit
    const damageTaken = shield.maxHits - shield.hitsLeft;
    if (damageTaken >= 1) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      for (let i = 0; i < damageTaken * 3; i++) {
        const fy = shield.y + ((i + 1) / (damageTaken * 3 + 1)) * shield.h;
        ctx.beginPath();
        ctx.moveTo(shield.x, fy);
        ctx.lineTo(shield.x + shield.w * 0.6, fy + 10);
        ctx.lineTo(shield.x + shield.w, fy - 6);
        ctx.stroke();
      }
    }

    // Remaining hits + time tag right next to shield
    ctx.fillStyle = '#E0F2FE';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    const labelX = shield.side === 'left' ? shield.x + shield.w + 22 : shield.x - 22;
    ctx.fillText(`${shield.hitsLeft}/3`, labelX, shield.y + 20);
    ctx.fillStyle = '#67E8F9';
    ctx.fillText(`${Math.ceil(shield.timeLeft)}s`, labelX, shield.y + 38);

    ctx.restore();
  }

  private renderBall(ctx: CanvasRenderingContext2D): void {
    ctx.save();

    // Trail
    for (let i = 0; i < this.ball.trail.length; i++) {
      const t = this.ball.trail[i];
      const frac = (i + 1) / this.ball.trail.length;
      ctx.globalAlpha = frac * 0.45;
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.arc(t.x, t.y, BALL_RADIUS * frac, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Ball Breaker Golden Ratio Spin Ring around the ball
    if (this.ball.ballBreaker) {
      const spinAngle = performance.now() * 0.015;
      ctx.save();
      ctx.translate(this.ball.x, this.ball.y);
      ctx.rotate(spinAngle);
      ctx.strokeStyle = '#10B981';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, BALL_RADIUS + 10, 0, Math.PI * 1.4);
      ctx.stroke();

      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, BALL_RADIUS + 15, Math.PI, Math.PI * 2.2);
      ctx.stroke();
      ctx.restore();

      // Remaining boomerang pip counter
      ctx.fillStyle = '#FDE047';
      ctx.font = '700 13px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`SPIN x${this.ball.ballBreaker.bouncesLeft}`, this.ball.x, this.ball.y - 24);
    }

    // Stored Velocity Arrow during The World's Time Stop
    if (this.timeStopRemaining > 0 && this.ball.frozenStoredVel) {
      const mag = Math.hypot(this.ball.frozenStoredVel.vx, this.ball.frozenStoredVel.vy) || 1;
      const nx = this.ball.frozenStoredVel.vx / mag;
      const ny = this.ball.frozenStoredVel.vy / mag;
      const len = 78;
      ctx.save();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(this.ball.x, this.ball.y);
      ctx.lineTo(this.ball.x + nx * len, this.ball.y + ny * len);
      ctx.stroke();

      // Arrowhead
      const headAng = Math.atan2(ny, nx);
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(this.ball.x + nx * (len + 10), this.ball.y + ny * (len + 10));
      ctx.lineTo(
        this.ball.x + nx * (len - 6) + Math.cos(headAng + 1.57) * 8,
        this.ball.y + ny * (len - 6) + Math.sin(headAng + 1.57) * 8
      );
      ctx.lineTo(
        this.ball.x + nx * (len - 6) - Math.cos(headAng + 1.57) * 8,
        this.ball.y + ny * (len - 6) - Math.sin(headAng + 1.57) * 8
      );
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Ball Core
    ctx.shadowColor = this.ball.accentColor;
    ctx.shadowBlur = this.ball.isTuskShot || this.ball.isStarShot ? 22 : 12;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(this.ball.x, this.ball.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 2.5;
    ctx.strokeStyle = this.ball.accentColor;
    ctx.stroke();

    ctx.restore();
  }

  private renderSpeedLines(ctx: CanvasRenderingContext2D, color: string, intensity: number): void {
    ctx.save();
    ctx.globalAlpha = Math.min(0.42, intensity * 0.42);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2;
    const lineCount = 26;
    const phase = Math.floor(performance.now() / 45);
    for (let i = 0; i < lineCount; i++) {
      const ang = (i / lineCount) * Math.PI * 2 + (phase % 3) * 0.08;
      const r1 = 420 + ((i * 53) % 160);
      const r2 = 960;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderCallout(ctx: CanvasRenderingContext2D, callout: MangaCallout): void {
    const progress = 1 - callout.life / callout.maxLife;
    const alpha = callout.life < 0.25 ? callout.life / 0.25 : 1;
    const slideX = progress < 0.14 ? (1 - progress / 0.14) * 35 : 0;

    ctx.save();
    ctx.globalAlpha = alpha;
    const xPos = callout.side === 'left' ? 110 - slideX : WORLD_W - 110 + slideX;
    const yPos = 64;

    ctx.textAlign = callout.side === 'left' ? 'left' : 'right';
    ctx.font = '900 34px "Big Shoulders Display", sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#0B0D14';
    ctx.strokeText(callout.jp, xPos, yPos);
    ctx.fillStyle = callout.color;
    ctx.fillText(callout.jp, xPos, yPos);

    ctx.font = '800 16px "JetBrains Mono", monospace';
    ctx.lineWidth = 4;
    ctx.strokeText(callout.romaji, xPos, yPos + 22);
    ctx.fillStyle = callout.secondaryColor;
    ctx.fillText(callout.romaji, xPos, yPos + 22);
    ctx.restore();
  }

  private clamp(val: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, val));
  }
}
