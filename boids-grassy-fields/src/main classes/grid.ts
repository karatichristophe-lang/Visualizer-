import * as PIXI from 'pixi.js';

import { Insect } from "./insect";
import { Settings } from "../settings";
import { Vector, vectorDistance } from "../auxilliary files/vector";
import { DebugTheme, Theme } from "../graphics/colorTheme";

const CELL_SIZE = Settings.INSECT_GRID_CELL_SIZE;
const HALF_CELL_SIZE = CELL_SIZE / 2;

type Shockwave = {
    center: Vector;
    graphics: PIXI.Graphics;
    durationLeft: number;
    tilesHit: Set<string>; // Keep track of which tiles have already been hit by this shockwave
    scale: number;// scale factor for the shockwave's visual representation
};

type ShockwaveTile = {
    tile: PIXI.Sprite;
    animationProgress: number; // 0 to 1, where 0 is the start of the animation and 1 is the end
    currentSize: number; // Current size of the tile during the animation
    originalPos: Vector; // Store the original position of the tile for animation purposes
};

export class Grid {
    private insectGrid: Map<string, Insect[]>;

    private debugGraphics: PIXI.Graphics;
    private gridWidth: number;
    private gridHeight: number;

    private shockwaves: Shockwave[] = [];
    private shockwaveCooldownLeft: number = 0; // When this reaches 0, a new shockwave can be created
    private shockwaveTiles: ShockwaveTile[] = []; // Tiles that are currently being animated by a shockwave

    public gridContainer: PIXI.Container;
    public tileContainer: PIXI.Container;

    constructor(tileTexture: PIXI.Texture<PIXI.TextureSource<any>>, windowWidth: number, windowHeight: number, debugGraphics: PIXI.Graphics) {
        this.insectGrid = new Map<string, Insect[]>();
        this.gridContainer = new PIXI.Container();
        this.tileContainer = new PIXI.Container();
        this.gridContainer.addChild(this.tileContainer);

        this.debugGraphics = debugGraphics;
        this.gridWidth = windowWidth + 2 * CELL_SIZE; // Make grid width slightly larger than window width
        this.gridHeight = windowHeight + 2 * CELL_SIZE; // Make grid height slightly larger than window height

        for (let x = -CELL_SIZE; x < this.gridWidth; x += CELL_SIZE) {
            for (let y = -CELL_SIZE; y < this.gridHeight; y += CELL_SIZE) {
                const tile = new PIXI.Sprite(tileTexture);
                const xPos = x + HALF_CELL_SIZE; // Center the tile in the cell
                const yPos = y + HALF_CELL_SIZE;
                tile.x = xPos;
                tile.y = yPos
                tile.anchor.set(0.5); // Set anchor to center for proper scaling
                tile.label = this.getKeyFromVector(new Vector(xPos, yPos));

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
                // Draw the outline of the shockwave
                const radius = this.getShockwaveRadius(shockwave);
                const alpha = 0.05 * shockwave.durationLeft / Settings.SHOCKWAVE_DURATION; // Fade out effect
                const width = Settings.SHOCKWAVE_WIDTH * (shockwave.durationLeft / Settings.SHOCKWAVE_DURATION);
                shockwave.graphics.setStrokeStyle({ width, alpha, color: Theme.black });
                shockwave.graphics.circle(shockwave.center.x, shockwave.center.y, radius);
                shockwave.graphics.stroke();
            } else if (shockwave.durationLeft <= 0) {
                this.gridContainer.removeChild(shockwave.graphics);
                this.shockwaves.splice(i, 1);
                continue; // Skip to the next shockwave since this one is done
            }

            // Collect tiles affected by the shockwave
            for (const tile of this.tileContainer.children) {
                const tileSprite = tile as PIXI.Sprite;
                const tileKey = tileSprite.label as string;

                const tileCenter = this.getTileCenterFromKey(tileKey);
                const distanceToCenter = vectorDistance(tileCenter, shockwave.center);
                const shockwaveRadius = this.getShockwaveRadius(shockwave);
                const isWithinRadius = distanceToCenter <= shockwaveRadius;
                const hasAlreadyBeenHit = shockwave.tilesHit.has(tileKey);

                if (isWithinRadius && !hasAlreadyBeenHit) {
                    shockwave.tilesHit.add(tileKey);
                    this.shockwaveTiles.push({
                        tile: tileSprite,
                        animationProgress: 0, // Start the animation
                        currentSize: 1, // Start with the original size
                        originalPos: tileCenter // Store the original position of the tile
                    });
                }
            }
        }

        // Animate tiles affected by the shockwave
        for (let i = this.shockwaveTiles.length - 1; i >= 0; i--) {
            const shockwaveTile = this.shockwaveTiles[i];
            shockwaveTile.animationProgress += 1 / Settings.SHOCKWAVE_TILE_ANIMATION_DURATION;
            if (shockwaveTile.animationProgress <= 0.25) { //changed it from 0.5 to 0.25 to make the animation faster
                shockwaveTile.tile.y -= 0.6; // Move up for the first half of the animation
                shockwaveTile.currentSize += 0.004; // Increase the size // changed it from 0.008 to 0.004 to make the scaling slower
                shockwaveTile.tile.scale.set(shockwaveTile.currentSize); // Scale up slightly in first half
            }
            else if (shockwaveTile.animationProgress <= 1) {
                shockwaveTile.tile.y += 0.25; // Move down for the second half of the animation
                shockwaveTile.currentSize -= 0.004; // Decrease the size
                shockwaveTile.tile.scale.set(shockwaveTile.currentSize); // Scale down slightly in second half
            }
            else {
                shockwaveTile.tile.y = shockwaveTile.originalPos.y; // Reset to original position
                shockwaveTile.tile.scale.set(1); // Reset scale to original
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

    public getTileCenterFromKey(key: string): Vector {
        const [col, row] = key.split(',').map(Number);
        return new Vector(col * CELL_SIZE + HALF_CELL_SIZE, row * CELL_SIZE + HALF_CELL_SIZE);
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

    public createShockwave(center: Vector, scale = 1) {
        //if (this.shockwaveCooldownLeft > 0) {
        //    console.log(`Shockwave is on cooldown. ${this.shockwaveCooldownLeft} ticks remaining.`);
        //    return;
        //}
        //this.shockwaveCooldownLeft = Settings.SHOCKWAVE_COOLDOWN;
        const shockwaveGraphics = new PIXI.Graphics();
        this.gridContainer.addChild(shockwaveGraphics);

        this.shockwaves.push({
            center,
            graphics: shockwaveGraphics,
            durationLeft: Settings.SHOCKWAVE_DURATION,
            tilesHit: new Set<string>(),
            scale, // Initialize the scale factor for the shockwave's visual representation
        });
    }

    // draws the grid for debugging purposes
    public drawDebug() {
        if (!this.debugGraphics) return;
        this.debugGraphics.setStrokeStyle({ width: 2, color: DebugTheme.grid, alpha: 0.25 });
        for (let x = 0; x < this.gridWidth; x += CELL_SIZE) {
            this.debugGraphics.moveTo(x, 0);
            this.debugGraphics.lineTo(x, this.gridHeight);
        }
        for (let y = 0; y < this.gridHeight; y += CELL_SIZE) {
            this.debugGraphics.moveTo(0, y);
            this.debugGraphics.lineTo(this.gridWidth, y);
        }
        this.debugGraphics.stroke();
    }

    //private getShockwaveRadius(shockwave: Shockwave): number {
    //    return (Settings.SHOCKWAVE_DURATION - shockwave.durationLeft) * Settings.SHOCKWAVE_SPEED;
    //}

    private getShockwaveRadius(shockwave: Shockwave): number {
    const elapsed =
        Settings.SHOCKWAVE_DURATION - shockwave.durationLeft;

    return elapsed * Settings.SHOCKWAVE_SPEED * shockwave.scale;
    }
}