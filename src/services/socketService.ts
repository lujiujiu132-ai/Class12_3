/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { io, Socket } from "socket.io-client";
import { GameState } from "../types";

class SocketService {
  public socket: Socket | null = null;
  private onStateUpdate: ((state: GameState) => void) | null = null;
  private onEffect: ((data: any) => void) | null = null;

  connect(onInit: (id: string, state: GameState) => void) {
    if (this.socket?.connected) return;
    
    console.log("SocketService: 正在尝试连接服务器...");
    
    this.socket = io({
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
      timeout: 20000,
    });

    this.socket.on("connect", () => {
      console.log("SocketService: 连接成功! Socket ID:", this.socket?.id);
      // 连接成功后立即发送 join
      this.join();
    });

    this.socket.on("connect_error", (err) => {
      console.error("SocketService: 连接错误:", err.message);
    });

    this.socket.on("init", (data: { id: string, gameState: GameState }) => {
      console.log("SocketService: 收到服务器初始化数据");
      onInit(data.id, data.gameState);
    });

    this.socket.on("gameState", (state: GameState) => {
      if (this.onStateUpdate) this.onStateUpdate(state);
    });

    this.socket.on("effect", (data: any) => {
      if (this.onEffect) this.onEffect(data);
    });
  }

  join() {
    console.log("SocketService: 发送 'join' 请求...");
    this.socket?.emit("join");
  }

  move(vx: number, facing: 'left' | 'right') {
    this.socket?.emit("move", { vx, facing });
  }

  jump() {
    this.socket?.emit("jump");
  }

  disconnect() {
    console.log("SocketService: 断开连接");
    this.socket?.disconnect();
    this.socket = null;
  }

  subscribe(onUpdate: (state: GameState) => void, onEffect: (data: any) => void) {
    this.onStateUpdate = onUpdate;
    this.onEffect = onEffect;
  }
}

export const socketService = new SocketService();
