/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Point {
  x: number;
  y: number;
}

export enum ItemType {
  RED_FOOD = 'RED_FOOD',
  YELLOW_FOOD = 'YELLOW_FOOD',
  GREEN_DIAMOND = 'GREEN_DIAMOND',
  BOMB = 'BOMB'
}

export interface GameItem {
  id: string;
  type: ItemType;
  x: number;
  y: number;
  width: number;
  height: number;
  points: number;
}

export interface PlayerState {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  score: number;
  isP1: boolean;
  isNPC: boolean;
  isGrounded: boolean;
  facing: 'left' | 'right';
}

export interface GameState {
  players: { [id: string]: PlayerState };
  items: GameItem[];
  timer: number; // in seconds
  status: 'waiting' | 'playing' | 'ended';
}

export const WORLD_WIDTH = 800;
export const WORLD_HEIGHT = 600;

export interface Platform {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const PLATFORMS: Platform[] = [
  { x: 0, y: 560, width: 800, height: 40 }, // Ground
  { x: 100, y: 450, width: 200, height: 20 },
  { x: 500, y: 450, width: 200, height: 20 },
  { x: 300, y: 350, width: 200, height: 20 },
  { x: 50, y: 250, width: 150, height: 20 },
  { x: 600, y: 250, width: 150, height: 20 },
  { x: 300, y: 150, width: 200, height: 20 },
];
