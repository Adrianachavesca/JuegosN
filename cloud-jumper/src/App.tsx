/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Play, RotateCcw, Trophy, ArrowLeft, ArrowRight } from 'lucide-react';

// --- Constants ---
const CANVAS_WIDTH = 400;
const CANVAS_HEIGHT = 600;
const GRAVITY = 0.4;
const JUMP_FORCE = -12;
const PLAYER_RADIUS = 15;
const CLOUD_WIDTH_BASE = 85;
const CLOUD_HEIGHT = 20;
const INITIAL_CLOUD_COUNT = 8;
const PLAYER_SPEED = 6;
const LEVEL_THRESHOLD = 5000;

// --- Types ---
interface Cloud {
  x: number;
  y: number;
  width: number;
  height: number;
  circles: { dx: number; dy: number; r: number }[]; // For the "fluffy" look
}

interface Particle {
  x: number;
  y: number;
  size: number;
  speed: number;
}

interface GameState {
  player: {
    x: number;
    y: number;
    vy: number;
    rotation: number;
  };
  clouds: Cloud[];
  bgClouds: Particle[];
  particles: Particle[];
  score: number;
  highScore: number;
  level: number;
  status: 'START' | 'PLAYING' | 'LEVEL_UP' | 'GAME_OVER';
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<'START' | 'PLAYING' | 'LEVEL_UP' | 'GAME_OVER'>('START');
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [level, setLevel] = useState(1);
  const requestRef = useRef<number>(null);
  
  // Input tracking
  const keys = useRef<{ [key: string]: boolean }>({});

  // Game vars maintained in refs
  const pPos = useRef({ x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT - 100, vy: 0, rotation: 0 });
  const clouds = useRef<Cloud[]>([]);
  const bgClouds = useRef<Particle[]>([]);
  const particles = useRef<Particle[]>([]);
  const currentLevel = useRef(1);
  const currentScore = useRef(0);

  const initGame = () => {
    pPos.current = { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT - 100, vy: JUMP_FORCE, rotation: 0 };
    currentScore.current = 0;
    setScore(0);
    
    // Initial clouds
    const initialClouds: Cloud[] = [];
    // Base platform
    initialClouds.push(createCloudData(0, CANVAS_HEIGHT - 25, CANVAS_WIDTH, 25));

    for (let i = 1; i < INITIAL_CLOUD_COUNT; i++) {
      initialClouds.push(generateCloud(CANVAS_HEIGHT - (i * 105)));
    }
    clouds.current = initialClouds;

    // Background clouds for parallax
    bgClouds.current = Array.from({ length: 15 }, () => ({
      x: Math.random() * CANVAS_WIDTH,
      y: Math.random() * CANVAS_HEIGHT,
      size: 20 + Math.random() * 40,
      speed: 0.2 + Math.random() * 0.5
    }));

    // Sparkle particles
    particles.current = Array.from({ length: 20 }, () => ({
      x: Math.random() * CANVAS_WIDTH,
      y: Math.random() * CANVAS_HEIGHT,
      size: 1 + Math.random() * 2,
      speed: 0.5 + Math.random() * 1
    }));
  };

  const createCloudData = (x: number, y: number, width: number, height: number): Cloud => {
    const circles = [];
    const count = Math.floor(width / 15) + 2;
    for (let i = 0; i < count; i++) {
      circles.push({
        dx: (i / count) * width,
        dy: (Math.random() - 0.5) * 10,
        r: 10 + Math.random() * 15
      });
    }
    return { x, y, width, height, circles };
  };

  const generateCloud = (y: number): Cloud => {
    const isLevel2 = currentLevel.current >= 2;
    const width = isLevel2 ? CLOUD_WIDTH_BASE * 0.75 : CLOUD_WIDTH_BASE;
    return createCloudData(Math.random() * (CANVAS_WIDTH - width), y, width, CLOUD_HEIGHT);
  };

  const update = () => {
    if (gameState !== 'PLAYING') return;

    // Movement
    if (keys.current['ArrowLeft'] || keys.current['a'] || keys.current['A']) {
      pPos.current.x -= PLAYER_SPEED;
      pPos.current.rotation = Math.max(pPos.current.rotation - 0.1, -0.2);
    } else if (keys.current['ArrowRight'] || keys.current['d'] || keys.current['D']) {
      pPos.current.x += PLAYER_SPEED;
      pPos.current.rotation = Math.min(pPos.current.rotation + 0.1, 0.2);
    } else {
      pPos.current.rotation *= 0.8;
    }

    // Screen wrap
    if (pPos.current.x < -PLAYER_RADIUS) pPos.current.x = CANVAS_WIDTH + PLAYER_RADIUS;
    if (pPos.current.x > CANVAS_WIDTH + PLAYER_RADIUS) pPos.current.x = -PLAYER_RADIUS;

    // Gravity
    pPos.current.vy += GRAVITY;
    pPos.current.y += pPos.current.vy;

    // Collisions (only when falling)
    if (pPos.current.vy > 0) {
      clouds.current.forEach(cloud => {
        if (
          pPos.current.x + PLAYER_RADIUS > cloud.x &&
          pPos.current.x - PLAYER_RADIUS < cloud.x + cloud.width &&
          pPos.current.y + PLAYER_RADIUS > cloud.y &&
          pPos.current.y + PLAYER_RADIUS < cloud.y + cloud.height + pPos.current.vy
        ) {
          pPos.current.vy = JUMP_FORCE;
          pPos.current.y = cloud.y - PLAYER_RADIUS;
        }
      });
    }

    // Camera follow (Vertical scrolling)
    if (pPos.current.y < CANVAS_HEIGHT / 2) {
      const diff = CANVAS_HEIGHT / 2 - pPos.current.y;
      pPos.current.y = CANVAS_HEIGHT / 2;
      
      // Move everything down (Camera scrolling)
      clouds.current.forEach(cloud => { cloud.y += diff; });
      bgClouds.current.forEach(bg => { bg.y += diff * 0.4; }); // Parallax
      particles.current.forEach(p => { p.y += diff * 0.8; });
      
      // Update score
      currentScore.current += Math.floor(diff);
      setScore(currentScore.current);

      // Level check
      if (currentLevel.current === 1 && currentScore.current >= LEVEL_THRESHOLD) {
        currentLevel.current = 2;
        setLevel(2);
        setGameState('LEVEL_UP');
      }
    }

    // Recycle elements
    clouds.current = clouds.current.filter(c => c.y < CANVAS_HEIGHT + 50);
    while (clouds.current.length < INITIAL_CLOUD_COUNT) {
      const highestY = clouds.current.length > 0 ? Math.min(...clouds.current.map(c => c.y)) : CANVAS_HEIGHT;
      const gap = currentLevel.current >= 2 ? 130 : 105;
      clouds.current.push(generateCloud(highestY - gap));
    }

    // Background particles wrapping
    bgClouds.current.forEach(bg => {
      if (bg.y > CANVAS_HEIGHT + 100) {
        bg.y = -100;
        bg.x = Math.random() * CANVAS_WIDTH;
      }
    });
    particles.current.forEach(p => {
      if (p.y > CANVAS_HEIGHT) {
        p.y = -10;
        p.x = Math.random() * CANVAS_WIDTH;
      }
    });

    // Game Over
    if (pPos.current.y > CANVAS_HEIGHT + 100) {
      setGameState('GAME_OVER');
      if (currentScore.current > highScore) setHighScore(currentScore.current);
    }
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // 1. Background Gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    gradient.addColorStop(0, '#fdf4ff'); // Sky-top (Lavander-ish)
    gradient.addColorStop(0.5, '#e0f2fe'); // Mid-sky
    gradient.addColorStop(1, '#bae6fd'); // Sky-bottom
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // 2. Parallax Background Clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    bgClouds.current.forEach(bg => {
      ctx.beginPath();
      ctx.arc(bg.x, bg.y, bg.size, 0, Math.PI * 2);
      ctx.fill();
    });

    // 3. Particles
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    particles.current.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });

    // 4. Main Clouds
    clouds.current.forEach(cloud => {
      ctx.save();
      ctx.translate(cloud.x, cloud.y);
      
      // Shadow for depth
      ctx.fillStyle = 'rgba(200, 210, 230, 0.4)';
      cloud.circles.forEach(c => {
        ctx.beginPath();
        ctx.arc(c.dx, c.dy + 8, c.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Main White fluffy parts
      ctx.fillStyle = 'white';
      cloud.circles.forEach(c => {
        ctx.beginPath();
        ctx.arc(c.dx, c.dy, c.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // Top Highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      cloud.circles.forEach(c => {
        if (c.dy < 0) {
          ctx.beginPath();
          ctx.arc(c.dx, c.dy - 3, c.r * 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      ctx.restore();
    });

    // 5. Draw Player
    ctx.save();
    ctx.translate(pPos.current.x, pPos.current.y);
    ctx.rotate(pPos.current.rotation);
    
    // Character Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.beginPath();
    ctx.arc(2, 4, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();

    // Body
    const bodyColor = currentLevel.current >= 2 ? '#6366f1' : '#0ea5e9';
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    // Squash and stretch based on velocity
    const squash = Math.min(Math.max(1 - Math.abs(pPos.current.vy) * 0.02, 0.7), 1.3);
    const stretch = 1 / squash;
    ctx.scale(squash, stretch);
    ctx.arc(0, 0, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    
    // Eyes
    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.arc(-5, -3, 4, 0, Math.PI * 2);
    ctx.arc(5, -3, 4, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-5, -3, 2, 0, Math.PI * 2);
    ctx.arc(5, -3, 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  const render = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        update();
        draw(ctx);
      }
    }
    requestRef.current = requestAnimationFrame(render);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => { keys.current[e.key] = true; };
    const handleKeyUp = (e: KeyboardEvent) => { keys.current[e.key] = false; };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    
    requestRef.current = requestAnimationFrame(render);
    
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [gameState]);

  const startPlaying = () => {
    initGame();
    setGameState('PLAYING');
  };

  const continuePlaying = () => {
    setGameState('PLAYING');
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 font-sans text-slate-900">
      <div className="relative bg-white rounded-3xl shadow-2xl overflow-hidden border-8 border-slate-800" style={{ width: CANVAS_WIDTH, height: CANVAS_HEIGHT }}>
        {/* Canvas Game Area */}
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className="absolute inset-0"
        />

        {/* UI Overlay */}
        <div className="absolute top-4 left-4 flex flex-col gap-1 pointer-events-none">
          <div className="bg-white/80 backdrop-blur px-3 py-1 rounded-full text-sm font-bold shadow-sm flex items-center gap-2">
            <Trophy size={14} className="text-amber-500" />
            <span>{score.toLocaleString()}</span>
          </div>
          <div className="bg-white/80 backdrop-blur px-3 py-1 rounded-full text-xs font-medium shadow-sm w-fit">
            Nivel {level}
          </div>
        </div>

        {/* Start Screen */}
        <AnimatePresence>
          {gameState === 'START' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-10 bg-sky-100/90 backdrop-blur flex flex-col items-center justify-center p-8 text-center"
            >
              <motion.div
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
              >
                <h1 className="text-4xl font-black text-sky-600 mb-2 leading-none">CLOUD JUMPER</h1>
                <p className="text-sky-500 font-medium mb-8">¡Salta hasta las estrellas!</p>
              </motion.div>

              <div className="space-y-4 w-full">
                <button
                  onClick={startPlaying}
                  className="w-full bg-sky-500 hover:bg-sky-600 text-white font-bold py-4 rounded-2xl shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2"
                >
                  <Play size={24} fill="currentColor" />
                  JUGAR AHORA
                </button>
                
                <div className="flex gap-4 justify-center text-sky-400">
                  <div className="flex flex-col items-center gap-1">
                    <div className="flex gap-1">
                      <div className="p-2 bg-white rounded shadow-sm"><ArrowLeft size={16} /></div>
                      <div className="p-2 bg-white rounded shadow-sm"><ArrowRight size={16} /></div>
                    </div>
                    <span className="text-[10px] font-bold">MOVER</span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* Level Up Overlay */}
          {gameState === 'LEVEL_UP' && (
            <motion.div
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 2, opacity: 0 }}
              className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-sky-500/80 backdrop-blur-sm text-white text-center p-8"
            >
              <h2 className="text-5xl font-black mb-4">¡NIVEL COMPLETADO!</h2>
              <p className="text-xl mb-8 font-medium">Las nubes se están alejando...</p>
              <button
                onClick={continuePlaying}
                className="bg-white text-sky-500 px-8 py-3 rounded-full font-bold text-lg shadow-xl hover:bg-sky-50"
              >
                CONTINUAR
              </button>
            </motion.div>
          )}

          {/* Game Over Screen */}
          {gameState === 'GAME_OVER' && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="absolute inset-0 z-10 bg-rose-50/95 backdrop-blur flex flex-col items-center justify-center p-8 text-center"
            >
              <h2 className="text-4xl font-black text-rose-600 mb-2">¡GAME OVER!</h2>
              <div className="mb-8">
                <p className="text-rose-400 font-medium text-sm">HAS CAÍDO DEL CIELO</p>
              </div>

              <div className="bg-white p-6 rounded-3xl shadow-xl w-full mb-8 space-y-4">
                <div>
                  <span className="text-slate-400 text-xs font-bold uppercase tracking-widest">Puntuación</span>
                  <p className="text-4xl font-black text-slate-800">{score.toLocaleString()}</p>
                </div>
                <div className="h-px bg-slate-100" />
                <div>
                  <span className="text-slate-400 text-xs font-bold uppercase tracking-widest">Mejor Marca</span>
                  <p className="text-xl font-bold text-amber-500">{highScore.toLocaleString()}</p>
                </div>
              </div>

              <button
                onClick={startPlaying}
                className="w-full bg-rose-500 hover:bg-rose-600 text-white font-bold py-4 rounded-2xl shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2"
              >
                <RotateCcw size={24} />
                VOLVER A INTENTAR
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
