import express from "express";
import path from "path";
import { createServer } from "http";
import { Server } from "socket.io";
import { parse } from "csv-parse/sync";
import axios from "axios";
import { 
  GameState, 
  PlayerState, 
  WORLD_WIDTH, 
  WORLD_HEIGHT, 
  PLATFORMS, 
  ItemType, 
  GameItem,
  Platform
} from "./src/types";

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*",
  },
});

app.use(express.json());

const PORT = 3000;
const GAME_DURATION = 300; // 5 minutes
const TICK_RATE = 60;
const TICK_INTERVAL = 1000 / TICK_RATE;

// Game State
let gameState: GameState = {
  players: {},
  items: [],
  timer: GAME_DURATION,
  status: 'waiting',
};

// Physics constants
const GRAVITY = 0.5; // Slightly lower gravity
const JUMP_FORCE = -15; // Slightly higher jump
const MOVE_SPEED = 6;
const FRICTION = 0.85;

const NPC_ID = 'NPC_COM';

function resetGame() {
  gameState.timer = GAME_DURATION;
  gameState.items = [];
  gameState.status = 'playing';
  Object.values(gameState.players).forEach(p => {
    p.score = 0;
    p.x = p.isP1 ? 100 : 700;
    p.y = 500;
    p.vx = 0;
    p.vy = 0;
  });
}

function spawnItem() {
  if (gameState.status !== 'playing') return;
  if (gameState.items.length > 15) return; // Increased limit

  const id = Math.random().toString(36).substring(7);
  const types = [ItemType.RED_FOOD, ItemType.YELLOW_FOOD, ItemType.GREEN_DIAMOND, ItemType.BOMB];
  // More weight on food, less on bombs
  const typeIndices = [0, 0, 0, 0, 1, 1, 1, 2, 2, 3]; 
  const type = types[typeIndices[Math.floor(Math.random() * typeIndices.length)]];
  
  let points = 10;
  if (type === ItemType.YELLOW_FOOD) points = 20;
  if (type === ItemType.GREEN_DIAMOND) points = 50;
  if (type === ItemType.BOMB) points = -50;

  // Find a random platform to spawn on
  const platform = PLATFORMS[Math.floor(Math.random() * PLATFORMS.length)];
  const x = platform.x + Math.random() * (platform.width - 20) + 10;
  const y = platform.y - 30;

  gameState.items.push({
    id,
    type,
    x,
    y,
    width: 20,
    height: 20,
    points
  });
}

function updatePhysics() {
  if (gameState.status !== 'playing') return;

  // Update timer
  gameState.timer -= 1 / TICK_RATE;
  if (gameState.timer <= 0) {
    gameState.timer = 0;
    gameState.status = 'ended';
  }

  // Random item spawn - increased frequency (0.02 -> 0.04)
  if (Math.random() < 0.04) spawnItem();

  const playerIds = Object.keys(gameState.players);
  
  // NPC logic
  if (gameState.players[NPC_ID]) {
    const npc = gameState.players[NPC_ID];
    const target = gameState.items
      .filter(item => item.type !== ItemType.BOMB)
      .sort((a, b) => {
        const distA = Math.hypot(a.x - npc.x, a.y - npc.y);
        const distB = Math.hypot(b.x - npc.x, b.y - npc.y);
        return distA - distB;
      })[0];

    if (target) {
      // Horizontal movement
      const diffX = target.x - npc.x;
      if (Math.abs(diffX) > 10) {
        npc.vx = (diffX > 0 ? 1 : -1) * MOVE_SPEED * 0.7;
        npc.facing = diffX > 0 ? 'right' : 'left';
      } else {
        npc.vx = 0;
      }

      // Proactive Jumping logic
      if (npc.isGrounded) {
        // Jump if target is higher
        const isTargetHigher = target.y < npc.y - 40;
        // Jump if stuck (trying to move but x position is static - simulated by check against world bounds or just frequent jumps)
        const isStuckAtWall = (npc.x <= 0 || npc.x + npc.width >= WORLD_WIDTH);
        
        if (isTargetHigher && Math.random() < 0.1) {
            npc.vy = JUMP_FORCE;
            npc.isGrounded = false;
        } else if (Math.abs(npc.vx) > 0 && Math.random() < 0.02) {
            // Randomly jump while moving to traverse platforms
            npc.vy = JUMP_FORCE;
            npc.isGrounded = false;
        }
      }
    } else {
        // No items? Wander around
        if (npc.isGrounded && Math.random() < 0.01) {
            npc.vx = (Math.random() > 0.5 ? 1 : -1) * MOVE_SPEED * 0.5;
            if (Math.random() < 0.3) {
                npc.vy = JUMP_FORCE;
                npc.isGrounded = false;
            }
        }
    }
    
    // Emergency Jump if near a bomb
    const nearestBomb = gameState.items
        .filter(item => item.type === ItemType.BOMB)
        .find(bomb => Math.hypot(bomb.x - npc.x, bomb.y - npc.y) < 80);
    
    if (nearestBomb && npc.isGrounded) {
        if (Math.random() < 0.1) {
            npc.vy = JUMP_FORCE;
            npc.isGrounded = false;
            // Move away from bomb
            npc.vx = (nearestBomb.x < npc.x ? 1 : -1) * MOVE_SPEED;
        }
    }
  }

  playerIds.forEach(id => {
    const p = gameState.players[id];
    
    // Apply gravity
    p.vy += GRAVITY;
    p.x += p.vx;
    p.y += p.vy;

    // Apply friction to vx for players (keyboard control is usually discrete)
    if (!p.isNPC) {
        // Friction is handled by client sending 0 when key released, 
        // but let's ensure some decay if no input received
    }

    p.isGrounded = false;

    // Boundary check
    if (p.x < 0) p.x = 0;
    if (p.x + p.width > WORLD_WIDTH) p.x = WORLD_WIDTH - p.width;
    if (p.y < 0) { p.y = 0; p.vy = 0; }
    if (p.y + p.height > WORLD_HEIGHT) {
      p.y = WORLD_HEIGHT - p.height;
      p.vy = 0;
      p.isGrounded = true;
    }

    // Platform collision
    PLATFORMS.forEach(plat => {
      if (
        p.vy >= 0 &&
        p.y + p.height >= plat.y &&
        p.y + p.height <= plat.y + plat.height + p.vy &&
        p.x + p.width > plat.x &&
        p.x < plat.x + plat.width
      ) {
        p.y = plat.y - p.height;
        p.vy = 0;
        p.isGrounded = true;
      }
    });

    // Item collision
    gameState.items = gameState.items.filter(item => {
      const colliding = (
        p.x < item.x + item.width &&
        p.x + p.width > item.x &&
        p.y < item.y + item.height &&
        p.y + p.height > item.y
      );
      if (colliding) {
        p.score += item.points;
        io.emit('effect', { type: item.type === ItemType.BOMB ? 'bomb' : 'food', x: item.x, y: item.y, points: item.points });
        return false;
      }
      return true;
    });
  });

  io.emit('gameState', gameState);
}

setInterval(updatePhysics, TICK_INTERVAL);

// Auth with Google Sheets
app.post("/api/login", async (req, res) => {
  const { id, password } = req.body;
  if (!id || !password) {
    return res.status(400).json({ error: "Missing ID or password" });
  }

  console.log(`Login attempt for ID: ${id}`);

  try {
    const spreadsheetUrl = "https://docs.google.com/spreadsheets/d/1Djjklu6hFhOO9_ROPp2k4ZjZBvp-54Pb_Pu3n8q4Yjo/export?format=csv";
    
    // axios handles fetch-like behavior consistently in Node.js
    const response = await axios.get(spreadsheetUrl, { timeout: 10000 });
    const csvData = response.data;
    
    const records = parse(csvData, { columns: false, skip_empty_lines: true });

    // Google Sheets CSV format: NO, ID, PW
    // Index 0: NO, Index 1: ID, Index 2: PW
    const user = records.find((row: any) => {
        const rowId = row[1]?.toString().trim();
        const rowPw = row[2]?.toString().trim();
        return rowId === id.trim() && rowPw === password.trim();
    });

    if (user) {
      console.log(`[Auth] Login successful for user: ${id}`);
      res.json({ success: true });
    } else {
      console.warn(`[Auth] Login failed for user: ${id} - Invalid credentials`);
      res.status(401).json({ error: "Invalid credentials" });
    }
  } catch (error: any) {
    console.error("[Auth] Login error detail:", error.message || error);
    res.status(500).json({ error: "Internal Server Error during validation" });
  }
});

// WebSocket Handling
io.on("connection", (socket) => {
  console.log("Client connected", socket.id);

  socket.on("join", () => {
    const existingPlayers = Object.values(gameState.players).filter(p => !p.isNPC);
    const isP1 = existingPlayers.length === 0;
    
    // Remove NPC if it exists and a real player is joining as P2
    if (!isP1 && gameState.players[NPC_ID]) {
      delete gameState.players[NPC_ID];
      resetGame();
    }

    const newPlayer: PlayerState = {
      id: socket.id,
      x: isP1 ? 100 : 700,
      y: 500,
      vx: 0,
      vy: 0,
      width: 40,
      height: 40,
      score: 0,
      isP1,
      isNPC: false,
      isGrounded: false,
      facing: isP1 ? 'right' : 'left'
    };

    gameState.players[socket.id] = newPlayer;

    // If only one player, add NPC as P2
    if (Object.keys(gameState.players).length === 1 && !gameState.players[NPC_ID]) {
      gameState.players[NPC_ID] = {
        id: NPC_ID,
        x: 700,
        y: 500,
        vx: 0,
        vy: 0,
        width: 40,
        height: 40,
        score: 0,
        isP1: false,
        isNPC: true,
        isGrounded: false,
        facing: 'left'
      };
      resetGame();
    } else if (Object.keys(gameState.players).length === 2) {
      resetGame();
    }

    socket.emit('init', { id: socket.id, gameState });
  });

  socket.on("move", (data: { vx: number, facing: 'left' | 'right' }) => {
    if (gameState.players[socket.id]) {
      gameState.players[socket.id].vx = data.vx;
      gameState.players[socket.id].facing = data.facing;
    }
  });

  socket.on("jump", () => {
    const p = gameState.players[socket.id];
    if (p && p.isGrounded) {
      p.vy = JUMP_FORCE;
      p.isGrounded = false;
    }
  });

  socket.on("disconnect", () => {
    delete gameState.players[socket.id];
    const realPlayers = Object.values(gameState.players).filter(p => !p.isNPC);
    
    if (realPlayers.length === 1 && !gameState.players[NPC_ID]) {
      // Re-add NPC if only one real player left
      gameState.players[NPC_ID] = {
        id: NPC_ID,
        x: 700,
        y: 500,
        vx: 0,
        vy: 0,
        width: 40,
        height: 40,
        score: 0,
        isP1: !realPlayers[0].isP1,
        isNPC: true,
        isGrounded: false,
        facing: 'left'
      };
    } else if (realPlayers.length === 0) {
      gameState.status = 'waiting';
      delete gameState.players[NPC_ID];
    }
    console.log("Client disconnected", socket.id);
  });
});

async function startServer() {
  console.log("Starting Pixel Quest Server...");

  // Production Static Serving
  if (process.env.NODE_ENV === "production") {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    // In development, the Vite middleware handles assets.
    console.log("Development mode: Mounting Vite middleware...");
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`>>> Server is LIVE at http://0.0.0.0:${PORT}`);
    console.log(`>>> Socket.io is attached and listening for connections.`);
  });
}

startServer();
