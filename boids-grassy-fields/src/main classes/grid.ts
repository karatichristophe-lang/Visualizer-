import * as PIXI from 'pixi.js';

import { Insect } from "./insect";
import { Settings } from "../settings";
import { Vector, vectorDistance } from "../auxilliary files/vector";
import { DebugTheme, Theme } from "../graphics/colorTheme";
import { LakesLayer } from "../graphics/Lakes";// newly added to test lakes 
import { CloudsLayer } from "../graphics/Clouds";//newl added just to test clouds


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
    originalY: number; // Store the original Y position of the tile for animation purposes
};

export class Grid {
    private insectGrid: Map<string, Insect[]>;

    private debugGraphics: PIXI.Graphics;
    private windowWidth: number;
    private windowHeight: number;

    private shockwaves: Shockwave[] = [];
    private shockwaveCooldownLeft: number = 0; // When this reaches 0, a new shockwave can be created
    private shockwaveTiles: ShockwaveTile[] = []; // Tiles that are currently being animated by a shockwave
    private lakesLayer: LakesLayer; //newly added just testing for lakes
    public cloudsLayer: CloudsLayer;//newly added just testing clouds



    public gridContainer: PIXI.Container;
    public tileContainer: PIXI.Container;

    constructor(tileTexture: PIXI.Texture<PIXI.TextureSource<any>>, windowWidth: number, windowHeight: number, debugGraphics: PIXI.Graphics) {
        this.insectGrid = new Map<string, Insect[]>();
        this.gridContainer = new PIXI.Container();
        this.gridContainer.sortableChildren = true; //new just to test lakes
    
        this.tileContainer = new PIXI.Container();
        this.tileContainer.zIndex = 0;//new just test to test the lakes 
        this.gridContainer.addChild(this.tileContainer);
        
        this.lakesLayer = new LakesLayer(windowWidth, windowHeight);//newly added just test lakes 
        this.lakesLayer.container.zIndex = 10;//newly added just test lakes 
        this.gridContainer.addChild(this.lakesLayer.container);//newly added just to test lakes

        this.cloudsLayer = new CloudsLayer(windowWidth, windowHeight);// test clouds
        this.cloudsLayer.container.zIndex = 100; // High zIndex so it floats above lakes & birds, test clouds 
        this.cloudsLayer = new CloudsLayer(windowWidth, windowHeight);//test clouds
        this.cloudsLayer.container.zIndex = 100;//test clouds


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
        this.lakesLayer.update();//just testing lakes 
        this.cloudsLayer.update();//just testing clouds



        if (this.shockwaveCooldownLeft > 0) {
            this.shockwaveCooldownLeft--;
        }

        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
            const shockwave = this.shockwaves[i];
            shockwave.durationLeft--;
            shockwave.graphics.clear();


            if (shockwave.durationLeft <= 0) {
                this.gridContainer.removeChild(shockwave.graphics);
                this.shockwaves.splice(i, 1);
            }
        }

        // Collect tiles that must be animated by a shockwave
        for (const shockwave of this.shockwaves) {
            for (const tile of this.tileContainer.children) {
                const tileSprite = tile as PIXI.Sprite;
                const tileKey = tileSprite.label as string;

                const tileCenter = new Vector(tileSprite.x + CELL_SIZE / 2, tileSprite.y + CELL_SIZE / 2);
                const distanceToCenter = vectorDistance(tileCenter, shockwave.center);
                const shockwaveRadius = this.getShockwaveRadius(shockwave);
                const isWithinRadius = distanceToCenter <= shockwaveRadius;
                const hasAlreadyBeenHit = shockwave.tilesHit.has(tileKey);

                if (isWithinRadius && !hasAlreadyBeenHit) {
                    shockwave.tilesHit.add(tileKey);
                    this.shockwaveTiles.push({
                        tile: tileSprite,
                        animationProgress: 0, // Start the animation
                        originalY: tileSprite.y
                    });
                    // You can add any additional logic here for when a tile is affected by a shockwave
                    // Do something when the tile is within the shockwave
                }
            }
        }

        for (let i = this.shockwaveTiles.length - 1; i >= 0; i--) {
            const shockwaveTile = this.shockwaveTiles[i];
            shockwaveTile.animationProgress += 1 / Settings.SHOCKWAVE_TILE_ANIMATION_DURATION;
            if (shockwaveTile.animationProgress <= 0.5) {
                shockwaveTile.tile.y -= 0.6; // Move up for the first half of the animation
            }
            else if (shockwaveTile.animationProgress <= 1) {
                shockwaveTile.tile.y += 0.6; // Move up for the first half of the animation
            }
            else {
                shockwaveTile.tile.y = shockwaveTile.originalY; // Reset to original position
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
        this.gridContainer.addChild(shockwaveGraphics);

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