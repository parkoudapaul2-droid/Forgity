export type SpriteShape =
  | 'rectangle'
  | 'circle'
  | 'diamond'
  | 'triangle'
  | 'star'
  | 'capsule'
  | 'player_bot'
  | 'spaceship'
  | 'gem'
  | 'coin'
  | 'spike'
  | 'portal'
  | 'enemy_slime'
  | 'crate'
  | 'brick'
  | 'spring'
  | 'turret'
  | 'text';

export type BodyType = 'static' | 'dynamic' | 'kinematic' | 'trigger';

export type BehaviorType =
  | 'none'
  | 'player_platformer'
  | 'player_topdown'
  | 'patrol_horizontal'
  | 'patrol_vertical'
  | 'collectible'
  | 'hazard'
  | 'goal'
  | 'bounce_pad'
  | 'turret'
  | 'breakable_brick';

export interface BehaviorConfig {
  speed: number;
  jumpForce: number;
  patrolDistance: number;
  bounceForce: number;
  points: number;
  fireInterval: number;
  projectileSpeed: number;
  fireAngleDeg: number;
  shootEnabled: boolean;
}

export interface Entity2D {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // radians
  zIndex: number;
  shape: SpriteShape;
  color: string;
  strokeColor?: string;
  opacity: number;
  textContent?: string;
  imageDataUrl?: string;

  // Physics
  bodyType: BodyType;
  mass: number;
  gravityScale: number;
  restitution: number; // 0..1.2
  friction: number; // 0..1
  vx: number;
  vy: number;

  // Behavior & Logic
  behavior: BehaviorType;
  behaviorConfig: BehaviorConfig;
  script: string;
  tag: string;
}

export interface CameraConfig {
  followEntityId: string | null;
  zoom: number;
  smoothing: number;
  boundsClamp: boolean;
}

export interface Scene2D {
  id: string;
  name: string;
  worldWidth: number;
  worldHeight: number;
  backgroundColor: string;
  backgroundGradientTo: string;
  gravityX: number;
  gravityY: number;
  showStars: boolean;
  camera: CameraConfig;
  entities: Entity2D[];
}

export interface GameProject {
  id: string;
  title: string;
  activeSceneIndex: number;
  initialLives: number;
  scenes: Scene2D[];
}

export type PlayStatus = 'EDITING' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'GAME_OVER';

export type EditorTool = 'select' | 'draw_block' | 'pan';

export type StudioTab = 'scene' | 'entities' | 'physics' | 'script';

export interface RuntimeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface RuntimeProjectile {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  fromPlayer: boolean;
  life: number;
}

export interface RuntimeEntityState extends Entity2D {
  spawnX: number;
  spawnY: number;
  isGrounded: boolean;
  coyoteTimer: number;
  facing: 1 | -1;
  patrolOriginX: number;
  patrolOriginY: number;
  patrolPhase: number;
  fireCooldown: number;
  invulnTimer: number;
  collected: boolean;
  destroyed: boolean;
  flashTimer: number;
  animTime: number;
  prevX: number;
  prevY: number;
}

export interface EngineHUDState {
  status: PlayStatus;
  score: number;
  lives: number;
  elapsedSeconds: number;
  fps: number;
  entityCount: number;
  particleCount: number;
  sceneName: string;
  sceneIndex: number;
  totalScenes: number;
  scriptError: string | null;
}
