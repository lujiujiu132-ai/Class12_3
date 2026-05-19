/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { socketService } from '../services/socketService';
import { audioService } from '../services/audioService';
import { 
  GameState, 
  WORLD_WIDTH, 
  WORLD_HEIGHT, 
  PLATFORMS, 
  ItemType,
  PlayerState
} from '../types';
import { motion } from 'motion/react';
import { LogOut, Timer, Trophy, ShieldAlert } from 'lucide-react';

interface GameCanvasProps {
  onBack: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export default function GameCanvas({ onBack }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [myId, setMyId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [, setRenderTrigger] = useState(0); // Trigger UI re-renders
  
  const stateRef = useRef<GameState | null>(null);
  const particles = useRef<Particle[]>([]);
  const floaters = useRef<FloatingText[]>([]);

  // Current game state for JSX
  const gameState = stateRef.current;

  useEffect(() => {
    console.log("GameCanvas: 正在初始化音频与 Socket...");
    audioService.init();
    audioService.playBGM();

    const connectTimeout = setTimeout(() => {
      if (connecting && !stateRef.current) {
        console.warn("GameCanvas: 连接超时");
        setError("连接服务器超时，请尝试刷新页面。");
        setConnecting(false);
      }
    }, 15000);

    socketService.connect((id, state) => {
      console.log("GameCanvas: 收到服务器初始化响应", id);
      setMyId(id);
      stateRef.current = state;
      setConnecting(false);
      clearTimeout(connectTimeout);
    });

    socketService.subscribe(
      (state: GameState) => {
        stateRef.current = state;
        setConnecting(false);
        setError(null);
        setRenderTrigger(prev => prev + 1); // Update React state for UI (score/timer)
      },
      (effect: any) => {
        if (effect.type === 'bomb') {
          audioService.playBombSound();
          createExplosion(effect.x, effect.y, '#ff4400');
          floaters.current.push({ x: effect.x, y: effect.y, text: effect.points.toString(), color: '#ef4444', life: 1.0 });
          // Screen flash
          const canvas = canvasRef.current;
          if (canvas) {
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.fillStyle = 'rgba(255, 0, 0, 0.3)';
                ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
            }
          }
        } else {
          audioService.playEatSound();
          createExplosion(effect.x, effect.y, '#00ff44');
          floaters.current.push({ x: effect.x, y: effect.y, text: '+' + effect.points.toString(), color: '#10b981', life: 1.0 });
        }
      }
    );

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') socketService.move(-5, 'left');
      if (e.key === 'ArrowRight') socketService.move(5, 'right');
      if (e.key === 'ArrowUp' || e.key === ' ') {
        e.preventDefault();
        socketService.jump();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        socketService.move(0, e.key === 'ArrowLeft' ? 'left' : 'right');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    let animationId: number;
    const render = () => {
      draw();
      animationId = requestAnimationFrame(render);
    };
    render();

    return () => {
      console.log("GameCanvas: 组件卸载，断开连接...");
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      cancelAnimationFrame(animationId);
      socketService.disconnect();
    };
  }, []);

  const createExplosion = (x: number, y: number, color: string) => {
    for (let i = 0; i < 40; i++) {
      particles.current.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 15,
        vy: (Math.random() - 0.5) * 15,
        life: 1.5,
        color
      });
    }
  };

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background is always drawn
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    const gameState = stateRef.current;
    if (!gameState) return;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    for (let x = 0; x < WORLD_WIDTH; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y < WORLD_HEIGHT; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_WIDTH, y);
      ctx.stroke();
    }

    // Draw Platforms
    PLATFORMS.forEach(plat => {
      ctx.fillStyle = '#334155';
      ctx.fillRect(plat.x, plat.y, plat.width, plat.height);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.strokeRect(plat.x, plat.y, plat.width, plat.height);
    });

    // Draw Items
    gameState.items.forEach(item => {
      ctx.save();
      ctx.translate(item.x + 10, item.y + 10);
      
      if (item.type === ItemType.BOMB) {
        // Bomb body
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        // Shine
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-4, -4, 2, 0, Math.PI * 2);
        ctx.fill();
        // Fuse
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(5, -15);
        ctx.stroke();
      } else if (item.type === ItemType.RED_FOOD) {
        // Cherry style
        ctx.fillStyle = '#f87171';
        ctx.beginPath();
        ctx.arc(-4, 4, 6, 0, Math.PI * 2);
        ctx.arc(4, 4, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-4, -2);
        ctx.quadraticCurveTo(0, -10, 0, -12);
        ctx.moveTo(4, -2);
        ctx.quadraticCurveTo(0, -10, 0, -12);
        ctx.stroke();
      } else if (item.type === ItemType.YELLOW_FOOD) {
        // Lemon/Orange style
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Leaf
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.ellipse(0, -8, 4, 2, Math.PI/4, 0, Math.PI*2);
        ctx.fill();
      } else if (item.type === ItemType.GREEN_DIAMOND) {
        // Diamond
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(10, 0);
        ctx.lineTo(0, 10);
        ctx.lineTo(-10, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
    });

    // Draw Players
    const players = Object.values(gameState.players) as PlayerState[];
    players.forEach(p => {
      ctx.save();
      ctx.translate(p.x, p.y);
      
      if (p.isP1) {
        // Blue Robot
        ctx.fillStyle = '#3b82f6';
        ctx.fillRect(0, 0, p.width, p.height);
        // Eyes
        ctx.fillStyle = '#fff';
        const eyeX = p.facing === 'right' ? 25 : 5;
        ctx.fillRect(eyeX, 10, 10, 10);
        ctx.fillStyle = '#000';
        ctx.fillRect(eyeX + (p.facing === 'right' ? 5 : 2), 12, 3, 3);
      } else {
        // Yellow Alien
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(p.width/2, p.height/2, p.width/2, 0, Math.PI * 2);
        ctx.fill();
        // Eyes
        ctx.fillStyle = '#fff';
        const eyeX = p.facing === 'right' ? 25 : 5;
        ctx.beginPath();
        ctx.arc(eyeX, 20, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(eyeX + (p.facing === 'right' ? 2 : -2), 20, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Name Label
      ctx.fillStyle = '#fff';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.isNPC ? 'COM' : (p.id === myId ? 'YOU' : 'P2'), p.width/2, -10);

      ctx.restore();
    });

    // Particles
    particles.current = particles.current.filter(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.02;
      if (p.life <= 0) return false;
      ctx.save();
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.life;
      ctx.fillRect(p.x, p.y, 4, 4);
      ctx.restore();
      return true;
    });

    // Floating Text
    floaters.current = floaters.current.filter(f => {
      f.y -= 1;
      f.life -= 0.02;
      if (f.life <= 0) return false;
      ctx.save();
      ctx.fillStyle = f.color;
      ctx.globalAlpha = f.life;
      ctx.font = 'bold 20px font-mono';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
      return true;
    });
  };

  const formatTime = (seconds: number) => {
    const min = Math.floor(seconds / 60);
    const sec = Math.floor(seconds % 60);
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-4xl flex items-center justify-between mb-4 bg-slate-900 p-4 rounded-2xl border border-slate-800 shadow-xl">
        <div className="flex gap-8">
          {gameState && (Object.values(gameState.players) as PlayerState[]).sort((a,b) => a.isP1 ? -1 : 1).map(p => (
            <div key={p.id} className="flex flex-col">
              <span className={`text-xs font-bold uppercase tracking-tighter ${p.isP1 ? 'text-blue-400' : 'text-yellow-400'}`}>
                {p.isP1 ? '玩家 1' : (p.isNPC ? '电脑_COM' : '玩家 2')}
              </span>
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-slate-500" />
                <span className="text-2xl font-black text-white">{p.score}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-4">
          <div className="flex flex-col items-center px-6 py-2 bg-slate-800 rounded-xl border border-slate-700">
            <div className="flex items-center gap-2 text-slate-400 mb-1">
              <Timer className="w-4 h-4" />
              <span className="text-[10px] uppercase font-bold tracking-widest text-center">剩余时间</span>
            </div>
            <span className={`text-3xl font-mono font-bold ${gameState && gameState.timer < 30 ? 'text-red-500 animate-pulse' : 'text-white'}`}>
              {gameState ? formatTime(gameState.timer) : '5:00'}
            </span>
          </div>

          <button 
            onClick={onBack}
            className="p-3 bg-slate-800 hover:bg-red-500/20 border border-slate-700 hover:border-red-500/50 rounded-xl text-slate-400 hover:text-red-400 transition-all group"
            title="返回主界面"
          >
            <LogOut className="w-6 h-6" />
          </button>
        </div>
      </div>

      <div className="relative rounded-2xl overflow-hidden border-4 border-slate-800 shadow-2xl">
        <canvas 
          ref={canvasRef} 
          width={WORLD_WIDTH} 
          height={WORLD_HEIGHT}
          className="bg-slate-900 cursor-crosshair"
        />

        {connecting && (
          <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center text-center p-8">
            <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
            <p className="text-blue-400 font-bold uppercase tracking-widest"><span>正在连接竞技场...</span></p>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center text-center p-8">
             <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mb-4">
                <ShieldAlert className="text-red-500 w-8 h-8" />
             </div>
            <p className="text-red-400 font-bold mb-4"><span>{error}</span></p>
            <button 
              onClick={() => window.location.reload()}
              className="px-6 py-2 bg-slate-800 text-white rounded-lg hover:bg-slate-700 transition-all font-bold"
            >
              <span>重试</span>
            </button>
          </div>
        )}
        
        {gameState && gameState.status === 'waiting' && !connecting && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center text-center p-8">
            <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }}>
              <h2 className="text-4xl font-black text-white mb-4 uppercase tracking-tighter"><span>等待玩家加入...</span></h2>
              <p className="text-slate-400"><span>竞技场已就绪。加入以开始竞争。</span></p>
              <div className="mt-8 flex justify-center">
                <div className="w-3 h-3 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.3s] mx-1"></div>
                <div className="w-3 h-3 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.15s] mx-1"></div>
                <div className="w-3 h-3 bg-blue-500 rounded-full animate-bounce mx-1"></div>
              </div>
            </motion.div>
          </div>
        )}

        {gameState && gameState.status === 'ended' && (
          <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center text-center p-8">
            <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
              <h2 className="text-6xl font-black text-white mb-2 uppercase tracking-tighter"><span>游戏结束</span></h2>
              <div className="space-y-4 mb-8">
                {(Object.values(gameState.players) as PlayerState[]).sort((a,b) => b.score - a.score).map((p, idx) => (
                  <div key={p.id} className={`flex items-center justify-between gap-12 p-4 rounded-xl ${idx === 0 ? 'bg-yellow-500/20 border border-yellow-500/50' : 'bg-slate-800 border border-slate-700'}`}>
                    <div className="flex items-center gap-3">
                      <span className="text-2xl font-bold text-slate-500"><span>#{idx + 1}</span></span>
                      <span className={`text-xl font-bold ${p.isP1 ? 'text-blue-400' : 'text-yellow-400'}`}>
                        <span>{p.isP1 ? '玩家 1' : (p.isNPC ? '电脑_COM' : '玩家 2')}</span>
                      </span>
                    </div>
                    <span className="text-3xl font-black text-white"><span>{p.score}</span></span>
                  </div>
                ))}
              </div>
              <button 
                onClick={() => window.location.reload()}
                className="bg-blue-600 hover:bg-blue-500 px-8 py-4 rounded-xl font-black text-white uppercase tracking-widest transition-all hover:scale-105 active:scale-95"
              >
                <span>再玩一次</span>
              </button>
            </motion.div>
          </div>
        )}
      </div>

      <div className="mt-6 flex gap-6 text-slate-500 text-xs font-bold uppercase tracking-widest">
        <div className="flex items-center gap-2">
          <kbd className="px-2 py-1 bg-slate-800 rounded border border-slate-700 text-slate-300">方向键</kbd>
          <span>移动与跳跃</span>
        </div>
        <div className="flex items-center gap-2">
          <kbd className="px-2 py-1 bg-slate-800 rounded border border-slate-700 text-slate-300">空格</kbd>
          <span>跳跃</span>
        </div>
      </div>
    </div>
  );
}
