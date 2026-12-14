import * as PIXI from 'pixi.js';

import { Insect } from "./insect";
import { Settings } from "../settings";
import { Vector } from "../auxilliary files/vector";
import { DebugTheme } from "../graphics/colorTheme";

const CELL_SIZE = Settings.INSECT_GRID_CELL_SIZE;

export class Grid {
    private insectGrid: Map<string, Insect[]>;
    private debugGraphics: PIXI.Graphics;
    private windowWidth: number;
    private windowHeight: number;

    private shockwaveCooldownLeft: number = 0; // When this reaches 0, a new shockwave can be created

    public tileContainer: PIXI.Container;

    constructor(tileTexture: PIXI.Texture<PIXI.TextureSource<any>>, windowWidth: number, windowHeight: number, debugGraphics: PIXI.Graphics,) {
        this.insectGrid = new Map<string, Insect[]>();
        this.tileContainer = new PIXI.Container();
        this.debugGraphics = debugGraphics;
        this.windowWidth = windowWidth;
        this.windowHeight = windowHeight;

        for (let x = 0; x < windowWidth; x += CELL_SIZE) {
            for (let y = 0; y < windowHeight; y += CELL_SIZE) {
                const tile = new PIXI.Sprite(tileTexture);
                tile.x = x;
                tile.y = y;
                tile.label = this.getKeyFromVector(new Vector(x, y));
        
                this.tileContainer.addChild(tile);
            }
        }
    }

    public update() {
        this.insectGrid.clear();
        if (this.shockwaveCooldownLeft > 0) {
            this.shockwaveCooldownLeft--;
        }
    }

    public addInsect(insect: Insect) {
        const col = Math.floor(insect.position.x / CELL_SIZE);
        const row = Math.floor(insect.position.y / CELL_SIZE);
        const key = this.getKey(col, row);

        let bucket = this.insectGrid.get(key);
        if (!bucket) {
            bucket = [];
            this.insectGrid.set(key, bucket);
        }
        bucket.push(insect);
    }

    public getKey(col: number, row: number): string {
        return `${col},${row}`;
    }

    public getKeyFromVector(position: Vector): string {
        const col = Math.floor(position.x / CELL_SIZE);
        const row = Math.floor(position.y / CELL_SIZE);
        return this.getKey(col, row);
    }

    public getCoordinate(position: Vector): { col: number, row: number } {
        const col = Math.floor(position.x / CELL_SIZE);
        const row = Math.floor(position.y / CELL_SIZE);
        return { col, row };
    }

    public getInsectBucket(position: Vector | string): Insect[] | undefined {
        const key = typeof position === "string" ? position : this.getKeyFromVector(position);
        return this.insectGrid.get(key);
    }

    public getAllInsects(): number {
        let count = 0;
        for (const bucket of this.insectGrid.values()) {
            count += bucket.length;
        }
        return count;
    }

    public createShockwave(x: number, y: number) {
        if (this.shockwaveCooldownLeft > 0) {
            console.log(`Shockwave is on cooldown. ${this.shockwaveCooldownLeft} ticks remaining.`);
            return;
        }
    }

    // draws the grid for debugging purposes
    public drawDebug() {
        if (!this.debugGraphics) return;
        this.debugGraphics.setStrokeStyle({ width: 2, color: DebugTheme.grid, alpha: 0.25 });
        for (let x = 0; x < this.windowWidth; x += CELL_SIZE) {
            this.debugGraphics.moveTo(x, 0);
            this.debugGraphics.lineTo(x, this.windowHeight);
        }
        for (let y = 0; y < this.windowHeight; y += CELL_SIZE) {
            this.debugGraphics.moveTo(0, y);
            this.debugGraphics.lineTo(this.windowWidth, y);
        }
        this.debugGraphics.stroke();
    }
}