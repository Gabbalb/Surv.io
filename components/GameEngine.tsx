import React, { useEffect, useRef, useState } from 'react';
import { Vector2D, Entity, Bullet, EntityType, ChatMessage, ItemType } from '../types';
import { MAP_SIZE, PLAYER_RADIUS, PLAYER_SPEED, BULLET_SPEED, FIRE_RATE, COLORS, BULLET_RADIUS, BOT_COUNT, BOT_NAMES, LOOT_RADIUS, MAX_INVENTORY_SIZE } from '../constants';
import { generateBotTaunt } from '../services/geminiService';

interface GameEngineProps {
  playerName: string;
  onGameOver: (stats: { kills: number, rank: number }) => void;
  onAddMessage: (msg: ChatMessage) => void;
}

const GameEngine: React.FC<GameEngineProps> = ({ playerName, onGameOver, onAddMessage }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>();
  
  // Game State Refs (Mutable for performance)
  const entitiesRef = useRef<Entity[]>([]);
  const bulletsRef = useRef<Bullet[]>([]);
  const cameraRef = useRef<Vector2D>({ x: MAP_SIZE / 2, y: MAP_SIZE / 2 });
  const mouseRef = useRef<Vector2D>({ x: 0, y: 0 });
  const keysRef = useRef<Set<string>>(new Set());
  const lastFireTimeRef = useRef<number>(0);
  const killsRef = useRef<number>(0);
  const isGameOverRef = useRef<boolean>(false);
  
  // UI State sync
  const [health, setHealth] = useState(100);
  const [ammo, setAmmo] = useState(30);
  const [aliveCount, setAliveCount] = useState(BOT_COUNT + 1);
  const [inventory, setInventory] = useState<ItemType[]>([]);
  const [ping, setPing] = useState(20);

  // Math Helpers
  const distance = (v1: Vector2D, v2: Vector2D) => Math.hypot(v2.x - v1.x, v2.y - v1.y);
  const normalize = (v: Vector2D) => {
    const mag = Math.hypot(v.x, v.y);
    return mag === 0 ? { x: 0, y: 0 } : { x: v.x / mag, y: v.y / mag };
  };

  // Initialization
  useEffect(() => {
    initGame();
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('resize', handleResize);
    
    handleResize(); // Initial size
    requestRef.current = requestAnimationFrame(gameLoop);

    // Simulate Network Ping fluctuation
    const pingInterval = setInterval(() => {
        setPing(Math.floor(15 + Math.random() * 30));
    }, 2000);

    return () => {
      clearInterval(pingInterval);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('resize', handleResize);
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initGame = () => {
    const player: Entity = {
      id: 'player',
      type: EntityType.PLAYER,
      position: { x: MAP_SIZE / 2, y: MAP_SIZE / 2 },
      velocity: { x: 0, y: 0 },
      radius: PLAYER_RADIUS,
      rotation: 0,
      health: 100,
      maxHealth: 100,
      color: COLORS.playerBody,
      name: playerName,
      isDead: false,
      teamId: 1, // Team 1 is Player's team
      weapon: { cooldown: FIRE_RATE, lastShot: 0, ammo: 50 },
      inventory: []
    };

    const bots: Entity[] = Array.from({ length: BOT_COUNT }).map((_, i) => {
        // 30% chance to be an ally (Team 1), 70% chance to be enemy (Team 2)
        const isAlly = Math.random() < 0.3; 
        const teamId = isAlly ? 1 : 2;
        
        return {
            id: `bot-${i}`,
            type: EntityType.BOT,
            position: { x: Math.random() * MAP_SIZE, y: Math.random() * MAP_SIZE },
            velocity: { x: 0, y: 0 },
            radius: PLAYER_RADIUS,
            rotation: 0,
            health: 100,
            maxHealth: 100,
            color: isAlly ? COLORS.allyBody : COLORS.enemyBody,
            name: BOT_NAMES[i % BOT_NAMES.length],
            isDead: false,
            teamId: teamId,
            weapon: { cooldown: FIRE_RATE * 1.5, lastShot: 0, ammo: 999 },
            inventory: []
        };
    });

    // Add some crates/obstacles
    const crates: Entity[] = Array.from({ length: 40 }).map((_, i) => ({
        id: `crate-${i}`,
        type: EntityType.CRATE,
        position: { x: Math.random() * MAP_SIZE, y: Math.random() * MAP_SIZE },
        velocity: { x: 0, y: 0 },
        radius: 35,
        rotation: 0,
        health: 50,
        maxHealth: 50,
        color: COLORS.crate,
        name: '',
        isDead: false,
        teamId: 0, // Neutral
        weapon: { cooldown: 0, lastShot: 0, ammo: 0 },
        inventory: []
    }));

    entitiesRef.current = [player, ...bots, ...crates];
    isGameOverRef.current = false;
    killsRef.current = 0;
    setAliveCount(bots.length + 1);
    setInventory([]);
    setAmmo(50);
    setHealth(100);
  };

  // Inputs
  const handleResize = () => {
    if (canvasRef.current) {
      canvasRef.current.width = window.innerWidth;
      canvasRef.current.height = window.innerHeight;
    }
  };
  const handleKeyDown = (e: KeyboardEvent) => {
      keysRef.current.add(e.code);
      
      // Inventory Usage
      const num = parseInt(e.key);
      if (!isNaN(num) && num >= 1 && num <= 5) {
          useItem(num - 1);
      }
  };
  const handleKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.code);
  const handleMouseMove = (e: MouseEvent) => {
    if (canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      mouseRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }
  };
  
  const isMouseDown = useRef(false);
  const handleMouseDown = () => { isMouseDown.current = true; };
  const handleMouseUp = () => { isMouseDown.current = false; };

  const useItem = (index: number) => {
      const player = entitiesRef.current.find(e => e.id === 'player');
      if (!player || index >= player.inventory.length) return;

      const item = player.inventory[index];
      let used = false;

      if (item === ItemType.MEDKIT && player.health < player.maxHealth) {
          player.health = Math.min(player.maxHealth, player.health + 25);
          used = true;
      } else if (item === ItemType.AMMO_PACK) {
          player.weapon.ammo += 50;
          used = true;
      }

      if (used) {
          player.inventory.splice(index, 1);
          setInventory([...player.inventory]);
          if (item === ItemType.AMMO_PACK) setAmmo(player.weapon.ammo);
          if (item === ItemType.MEDKIT) setHealth(player.health);
      }
  };

  // Core Loop
  const gameLoop = (time: number) => {
    if (isGameOverRef.current) return;

    update(time);
    draw();
    requestRef.current = requestAnimationFrame(gameLoop);
  };

  const update = (time: number) => {
    const player = entitiesRef.current.find(e => e.id === 'player');
    if (!player || player.isDead) {
        if (!isGameOverRef.current) {
             isGameOverRef.current = true;
             onGameOver({ kills: killsRef.current, rank: entitiesRef.current.filter(e => e.type === EntityType.BOT && !e.isDead).length + 1 });
        }
        return;
    }

    // 1. Update Player Movement
    let dx = 0;
    let dy = 0;
    if (keysRef.current.has('KeyW')) dy -= 1;
    if (keysRef.current.has('KeyS')) dy += 1;
    if (keysRef.current.has('KeyA')) dx -= 1;
    if (keysRef.current.has('KeyD')) dx += 1;

    const moveDir = normalize({ x: dx, y: dy });
    player.position.x += moveDir.x * PLAYER_SPEED;
    player.position.y += moveDir.y * PLAYER_SPEED;

    // Clamp player to map
    player.position.x = Math.max(0, Math.min(MAP_SIZE, player.position.x));
    player.position.y = Math.max(0, Math.min(MAP_SIZE, player.position.y));

    // Update Rotation (Aim at mouse relative to screen center)
    const screenCenter = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const aimAngle = Math.atan2(mouseRef.current.y - screenCenter.y, mouseRef.current.x - screenCenter.x);
    player.rotation = aimAngle;

    // Player Shooting
    if (isMouseDown.current && time - lastFireTimeRef.current > FIRE_RATE && player.weapon.ammo > 0) {
      shoot(player, aimAngle);
      player.weapon.ammo--;
      setAmmo(player.weapon.ammo);
      lastFireTimeRef.current = time;
    }

    // Player Loot Pickup
    const loot = entitiesRef.current.filter(e => e.type === EntityType.LOOT);
    loot.forEach(l => {
        if (distance(player.position, l.position) < player.radius + l.radius) {
            if (player.inventory.length < MAX_INVENTORY_SIZE && l.lootType) {
                player.inventory.push(l.lootType);
                l.isDead = true; // Mark for removal
                setInventory([...player.inventory]);
            }
        }
    });

    // 2. Update Bots (Simple AI)
    entitiesRef.current.forEach(entity => {
      if (entity.type === EntityType.BOT && !entity.isDead) {
        updateBotAI(entity, time);
      }
    });

    // 3. Update Bullets
    bulletsRef.current.forEach(b => {
      b.position.x += b.velocity.x;
      b.position.y += b.velocity.y;
    });

    // Remove bullets out of bounds or range
    bulletsRef.current = bulletsRef.current.filter(b => 
      b.position.x >= 0 && b.position.x <= MAP_SIZE &&
      b.position.y >= 0 && b.position.y <= MAP_SIZE
    );

    // 4. Collision Detection
    // Bullet Hit Entity
    for (let i = bulletsRef.current.length - 1; i >= 0; i--) {
      const bullet = bulletsRef.current[i];
      let bulletHit = false;

      for (const entity of entitiesRef.current) {
        if (entity.isDead || entity.id === bullet.ownerId || entity.type === EntityType.LOOT) continue;
        
        // Friendly Fire Check (Teams)
        if (entity.teamId === bullet.teamId && entity.teamId !== 0) continue;

        if (distance(bullet.position, entity.position) < entity.radius + bullet.radius) {
          // HIT
          entity.health -= bullet.damage;
          bulletHit = true;
          
          if (entity.health <= 0) {
            entity.isDead = true;
            handleKill(bullet.ownerId, entity);
          }
          break; // Bullet hits one target
        }
      }
      if (bulletHit) {
        bulletsRef.current.splice(i, 1);
      }
    }

    // Cleanup dead entities (except loot, handled instantly above)
    // Actually, let's keep dead entities for a frame to process? No, just filter.
    // We need to keep LOOT that isn't dead.
    entitiesRef.current = entitiesRef.current.filter(e => !e.isDead);

    // 5. Update Camera
    cameraRef.current = {
      x: player.position.x - window.innerWidth / 2,
      y: player.position.y - window.innerHeight / 2
    };

    // 6. Sync UI
    if (Math.random() < 0.1) { // Throttle updates
        setHealth(player.health);
        setAliveCount(entitiesRef.current.filter(e => (e.type === EntityType.BOT || e.type === EntityType.PLAYER) && !e.isDead).length);
    }
  };

  const updateBotAI = (bot: Entity, time: number) => {
    // Find closest ENEMY target
    let closestTarget: Entity | null = null;
    let minDst = 600; // Vision range

    for (const target of entitiesRef.current) {
        if (target.id !== bot.id && !target.isDead && target.type !== EntityType.CRATE && target.type !== EntityType.LOOT) {
            // Check Teams: Attack if teams are different (and not neutral/crate)
            if (target.teamId !== bot.teamId) {
                const dst = distance(bot.position, target.position);
                if (dst < minDst) {
                    minDst = dst;
                    closestTarget = target;
                }
            }
        }
    }

    if (closestTarget) {
        // Chase
        const angle = Math.atan2(closestTarget.position.y - bot.position.y, closestTarget.position.x - bot.position.x);
        bot.rotation = angle;
        
        // Move towards but stop at shooting range
        if (minDst > 200) {
            bot.position.x += Math.cos(angle) * (PLAYER_SPEED * 0.8);
            bot.position.y += Math.sin(angle) * (PLAYER_SPEED * 0.8);
        }

        // Shoot
        if (time - bot.weapon.lastShot > bot.weapon.cooldown) {
            const spread = (Math.random() - 0.5) * 0.3; 
            shoot(bot, angle + spread);
            bot.weapon.lastShot = time;
        }
    } else {
        // Wander
        bot.position.x += Math.cos(bot.rotation) * (PLAYER_SPEED * 0.5);
        bot.position.y += Math.sin(bot.rotation) * (PLAYER_SPEED * 0.5);
        
        if (Math.random() < 0.02) {
            bot.rotation = Math.random() * Math.PI * 2;
        }
        
        if (bot.position.x < 0 || bot.position.x > MAP_SIZE || bot.position.y < 0 || bot.position.y > MAP_SIZE) {
            bot.rotation += Math.PI;
        }
    }
  };

  const shoot = (shooter: Entity, angle: number) => {
    const velocity = {
      x: Math.cos(angle) * BULLET_SPEED,
      y: Math.sin(angle) * BULLET_SPEED
    };
    
    bulletsRef.current.push({
      id: Math.random().toString(36),
      ownerId: shooter.id,
      teamId: shooter.teamId,
      position: {
        x: shooter.position.x + Math.cos(angle) * (shooter.radius + 10),
        y: shooter.position.y + Math.sin(angle) * (shooter.radius + 10)
      },
      velocity: velocity,
      radius: BULLET_RADIUS,
      damage: 15
    });
  };

  const handleKill = async (killerId: string, victim: Entity) => {
      // Drop Loot
      if (victim.type === EntityType.CRATE || victim.type === EntityType.BOT) {
          if (Math.random() > 0.4) {
              entitiesRef.current.push({
                  id: `loot-${Math.random()}`,
                  type: EntityType.LOOT,
                  position: { ...victim.position },
                  velocity: { x:0, y:0 },
                  radius: LOOT_RADIUS,
                  rotation: 0,
                  health: 0, maxHealth: 0,
                  color: '', 
                  name: 'Loot',
                  isDead: false,
                  teamId: 0,
                  weapon: { cooldown: 0, lastShot: 0, ammo: 0 },
                  inventory: [],
                  lootType: Math.random() > 0.5 ? ItemType.MEDKIT : ItemType.AMMO_PACK
              });
          }
      }

      if (victim.type === EntityType.PLAYER) return; 

      if (killerId === 'player') {
          killsRef.current += 1;
          if (Math.random() > 0.6) {
             const msg = await generateBotTaunt('death', playerName);
             onAddMessage({ sender: victim.name, text: msg });
          }
      }
  };

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(-cameraRef.current.x, -cameraRef.current.y);

    // Draw Grid
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 2;
    const gridSize = 100;
    const startX = Math.floor(cameraRef.current.x / gridSize) * gridSize;
    const startY = Math.floor(cameraRef.current.y / gridSize) * gridSize;
    const endX = startX + canvas.width + gridSize;
    const endY = startY + canvas.height + gridSize;

    ctx.beginPath();
    for (let x = startX; x < endX; x += gridSize) {
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
    }
    for (let y = startY; y < endY; y += gridSize) {
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
    }
    ctx.stroke();

    // Map Bounds
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 5;
    ctx.strokeRect(0,0, MAP_SIZE, MAP_SIZE);

    // Draw Entities
    entitiesRef.current.forEach(e => {
        if (e.isDead) return;

        if (e.type === EntityType.CRATE) {
            ctx.fillStyle = e.color;
            ctx.fillRect(e.position.x - e.radius, e.position.y - e.radius, e.radius*2, e.radius*2);
            ctx.strokeStyle = '#5c3a0b';
            ctx.strokeRect(e.position.x - e.radius, e.position.y - e.radius, e.radius*2, e.radius*2);
            ctx.beginPath();
            ctx.moveTo(e.position.x - e.radius, e.position.y - e.radius);
            ctx.lineTo(e.position.x + e.radius, e.position.y + e.radius);
            ctx.moveTo(e.position.x + e.radius, e.position.y - e.radius);
            ctx.lineTo(e.position.x - e.radius, e.position.y + e.radius);
            ctx.stroke();
        } else if (e.type === EntityType.LOOT && e.lootType) {
            ctx.fillStyle = e.lootType === ItemType.MEDKIT ? COLORS.lootMedkit : COLORS.lootAmmo;
            ctx.beginPath();
            ctx.arc(e.position.x, e.position.y, e.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 14px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(e.lootType === ItemType.MEDKIT ? '+' : 'A', e.position.x, e.position.y);
        } else if (e.type === EntityType.PLAYER || e.type === EntityType.BOT) {
            ctx.save();
            ctx.translate(e.position.x, e.position.y);
            ctx.rotate(e.rotation);

            // Set Color based on Team
            let handColor = e.color === COLORS.playerBody ? COLORS.playerHands : COLORS.enemyHands;
            let bodyColor = e.color;
            
            if (e.type === EntityType.BOT) {
                if (e.teamId === 1) { // Ally
                    bodyColor = COLORS.allyBody;
                    handColor = COLORS.allyHands;
                } else {
                    bodyColor = COLORS.enemyBody;
                    handColor = COLORS.enemyHands;
                }
            }

            // Hands
            ctx.fillStyle = handColor;
            ctx.beginPath();
            ctx.arc(15, 15, 10, 0, Math.PI * 2);
            ctx.arc(15, -15, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Body
            ctx.fillStyle = bodyColor;
            ctx.beginPath();
            ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = 'rgba(0,0,0,0.5)';
            ctx.stroke();
            ctx.restore();

            // Info
            ctx.fillStyle = '#000';
            ctx.font = 'bold 12px sans-serif';
            ctx.textAlign = 'center';
            const namePrefix = e.teamId === 1 && e.type === EntityType.BOT ? '[TEAM] ' : '';
            ctx.fillText(namePrefix + e.name, e.position.x, e.position.y - e.radius - 15);

            // HP Bar
            ctx.fillStyle = '#444';
            ctx.fillRect(e.position.x - 20, e.position.y - e.radius - 10, 40, 6);
            ctx.fillStyle = e.health > 50 ? '#22c55e' : e.health > 20 ? '#eab308' : '#ef4444';
            ctx.fillRect(e.position.x - 20, e.position.y - e.radius - 10, 40 * (e.health / e.maxHealth), 6);
        }
    });

    // Bullets
    bulletsRef.current.forEach(b => {
      ctx.fillStyle = COLORS.bullet;
      ctx.beginPath();
      ctx.arc(b.position.x, b.position.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        className="block w-full h-full cursor-crosshair"
      />
      
      {/* HUD Stats */}
      <div className="absolute bottom-4 left-4 text-white pointer-events-none flex flex-col gap-2">
        <div className="bg-black/50 p-3 rounded-lg backdrop-blur-sm border border-white/10 flex items-center gap-4">
           <div>
             <div className="text-xs text-gray-400 uppercase tracking-wider">Health</div>
             <div className="text-2xl font-bold text-green-400">{Math.ceil(health)}</div>
           </div>
           <div className="h-8 w-px bg-gray-600"></div>
           <div>
             <div className="text-xs text-gray-400 uppercase tracking-wider">Ammo</div>
             <div className="text-2xl font-bold text-yellow-400">{ammo}</div>
           </div>
        </div>
      </div>

      {/* Inventory HUD */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 pointer-events-auto">
          {Array.from({ length: MAX_INVENTORY_SIZE }).map((_, i) => (
              <div 
                key={i} 
                className={`w-14 h-14 rounded-lg border-2 flex items-center justify-center relative
                ${inventory[i] ? 'bg-black/60 border-gray-400' : 'bg-black/20 border-gray-700'}`}
                onClick={() => useItem(i)}
              >
                  <div className="absolute top-1 left-1 text-xs text-gray-500 font-mono">{i+1}</div>
                  {inventory[i] === ItemType.MEDKIT && (
                      <div className="text-red-500 text-2xl font-bold">+</div>
                  )}
                  {inventory[i] === ItemType.AMMO_PACK && (
                      <div className="text-yellow-500 text-xl font-bold">AM</div>
                  )}
              </div>
          ))}
      </div>
      
      {/* Top Right Stats + Network Sim */}
      <div className="absolute top-4 right-4 flex flex-col items-end gap-2 pointer-events-none">
        <div className="bg-black/50 p-2 px-3 rounded-lg backdrop-blur-sm text-white border border-white/10 flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${ping < 50 ? 'bg-green-500' : 'bg-yellow-500'}`}></div>
            <span className="font-mono text-xs text-gray-300">{ping}ms</span>
        </div>

        <div className="bg-black/50 p-4 rounded-lg backdrop-blur-sm text-white border border-white/10 min-w-[150px]">
            <div className="flex justify-between items-center mb-2">
                <span className="text-gray-400 uppercase text-xs">Alive</span>
                <span className="font-bold text-red-500 text-xl">{aliveCount}</span>
            </div>
            <div className="flex justify-between items-center">
                <span className="text-gray-400 uppercase text-xs">Kills</span>
                <span className="font-bold text-white text-xl">{killsRef.current}</span>
            </div>
        </div>
      </div>
    </>
  );
};

export default GameEngine;