import * as PIXI from 'pixi.js';

import { Insect } from "./insect";
import { Settings } from "../settings";
import { Vector, vectorDistance } from "../auxilliary files/vector";
import { DebugTheme, Theme } from "../graphics/colorTheme";

const CELL_SIZE = Settings.INSECT_GRID_CELL_SIZE;

type Shockwave = {
    center: Vector;
    graphics: PIXI.Graphics;
    durationLeft: number;
    tilesHit: Set<string>; // Keep track of which tiles have already been hit by this shockwave
};

type ShockwaveTile = {
    tile: PIXI.Sprite;
    animationProgress: number; // 0 to 1, where 0 is the start of the animation and 1 is the end
};

export class Grid {
    private insectGrid: Map<string, Insect[]>;
    
    private debugGraphics: PIXI.Graphics;
    private windowWidth: number;
    private windowHeight: number;
    
    private shockwaves: Shockwave[] = [];
    private shockwaveCooldownLeft: number = 0; // When this reaches 0, a new shockwave can be created
    private shockwaveTiles: ShockwaveTile[] = []; // Tiles that are currently being animated by a shockwave

    public tileContainer: PIXI.Container;

    constructor(tileTexture: PIXI.Texture<PIXI.TextureSource<any>>, windowWidth: number, windowHeight: number, debugGraphics: PIXI.Graphics) {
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

        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
            const shockwave = this.shockwaves[i];
            shockwave.durationLeft--;
            shockwave.graphics.clear();

            if (shockwave.durationLeft > 0) {
                const radius = this.getShockwaveRadius(shockwave);
                const alpha = 0.4 * shockwave.durationLeft / Settings.SHOCKWAVE_DURATION; // Fade out effect
                const width = Settings.SHOCKWAVE_WIDTH * (shockwave.durationLeft / Settings.SHOCKWAVE_DURATION);
                shockwave.graphics.setStrokeStyle({ width, alpha, color: Theme.black });
                shockwave.graphics.circle(shockwave.center.x, shockwave.center.y, radius);
                shockwave.graphics.stroke();
            } else {
                this.tileContainer.removeChild(shockwave.graphics);
                this.shockwaves.splice(i, 1);
            }
        }

        // Collect tiles that are affected by shockwaves
        for (let x = 0; x < this.windowWidth; x += CELL_SIZE) {
            for (let y = 0; y < this.windowHeight; y += CELL_SIZE) {
                const tileKey = this.getKeyFromVector(new Vector(x, y));
                const tile = this.tileContainer.getChildByLabel(tileKey) as PIXI.Sprite;
                if (!tile) continue;

                const tileCenter = new Vector(x + CELL_SIZE / 2, y + CELL_SIZE / 2);
                for (const shockwave of this.shockwaves) {
                    const distanceToCenter = vectorDistance(tileCenter, shockwave.center);
                    const shockwaveRadius = this.getShockwaveRadius(shockwave);

                    if (distanceToCenter <= shockwaveRadius && !shockwave.tilesHit.has(tileKey)) {
                        shockwave.tilesHit.add(tileKey);
                        this.shockwaveTiles.push({
                            tile,
                            animationProgress: 0 // Start the animation
                        });
                        // You can add any additional logic here for when a tile is affected by a shockwave
                        // Do something when the tile is within the shockwave
                    }
                }
            }
        }

        for (let i = this.shockwaveTiles.length - 1; i >= 0; i--) {
            const shockwaveTile = this.shockwaveTiles[i];
            shockwaveTile.animationProgress += 1 / Settings.SHOCKWAVE_TILE_ANIMATION_DURATION;
            if (shockwaveTile.animationProgress <= 0.5) {
                shockwaveTile.tile.tint = Theme.starlingLogging;
            }
            else if (shockwaveTile.animationProgress <= 1) {
                shockwaveTile.tile.tint = Theme.white;
            }
            else {
                shockwaveTile.tile.tint = Theme.white;
                this.shockwaveTiles.splice(i, 1);
            }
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

    public getTotalInsectCount(): number {
        let count = 0;
        for (const bucket of this.insectGrid.values()) {
            count += bucket.length;
        }
        return count;
    }

    public createShockwave(center: Vector) {
        if (this.shockwaveCooldownLeft > 0) {
            console.log(`Shockwave is on cooldown. ${this.shockwaveCooldownLeft} ticks remaining.`);
            return;
        }
        this.shockwaveCooldownLeft = Settings.SHOCKWAVE_COOLDOWN;
        const shockwaveGraphics = new PIXI.Graphics();
        this.tileContainer.addChild(shockwaveGraphics);

        this.shockwaves.push({
            center,
            graphics: shockwaveGraphics,
            durationLeft: Settings.SHOCKWAVE_DURATION,
            tilesHit: new Set<string>(),
        });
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

    private getShockwaveRadius(shockwave: Shockwave): number {
        return (Settings.SHOCKWAVE_DURATION - shockwave.durationLeft) * Settings.SHOCKWAVE_SPEED;
    }
}