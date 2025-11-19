export interface Vector2D {
  x: number;
  y: number;
}

export enum EntityType {
  PLAYER = 'PLAYER',
  BOT = 'BOT',
  CRATE = 'CRATE',
  LOOT = 'LOOT'
}

export enum ItemType {
  MEDKIT = 'MEDKIT',
  AMMO_PACK = 'AMMO_PACK'
}

export interface Entity {
  id: string;
  type: EntityType;
  position: Vector2D;
  velocity: Vector2D;
  radius: number;
  rotation: number;
  health: number;
  maxHealth: number;
  color: string;
  name: string;
  isDead: boolean;
  teamId: number; // 1 = Player/Ally, 2 = Enemy
  weapon: {
    cooldown: number;
    lastShot: number;
    ammo: number;
  };
  inventory: ItemType[];
  lootType?: ItemType; // Only for LOOT entities
  targetId?: string | null; // For bots
}

export interface Bullet {
  id: string;
  ownerId: string;
  teamId: number;
  position: Vector2D;
  velocity: Vector2D;
  radius: number;
  damage: number;
}

export interface GameConfig {
  mapSize: number;
  playerSpeed: number;
  bulletSpeed: number;
  botCount: number;
}

export interface ChatMessage {
  sender: string;
  text: string;
  isSystem?: boolean;
}