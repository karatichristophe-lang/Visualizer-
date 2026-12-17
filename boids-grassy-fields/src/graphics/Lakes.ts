import * as PIXI from 'pixi.js';

interface Ripple {
    x: number;
    y: number;
    radius: number;
    maxRadius: number;
    alpha: number;
}

interface Lake {
    x: number;
    y: number;
    rx: number;
    ry: number;
    pixelSize: number;
    ripples: Ripple[];
}

export class LakesLayer {
    public container: PIXI.Container;
    private graphics: PIXI.Graphics;
    private lakes: Lake[] = [];
    private needsRedraw = true;

    constructor(width: number, height: number) {
        this.container = new PIXI.Container();
        this.graphics = new PIXI.Graphics();
        this.container.addChild(this.graphics);

        // Place a few static top-down lakes around the field
        this.lakes = [
            { x: width * 0.25, y: height * 0.35, rx: 90, ry: 60, pixelSize: 6, ripples: [] },
            { x: width * 0.72, y: height * 0.65, rx: 110, ry: 70, pixelSize: 6, ripples: [] },
            { x: width * 0.60, y: height * 0.22, rx: 65, ry: 45, pixelSize: 6, ripples: [] },
        ];

        // Make the lakes clickable directly inside PixiJS
        this.graphics.eventMode = 'static';
        this.graphics.cursor = 'pointer';
        this.graphics.on('pointerdown', (e) => {
            const pos = e.getLocalPosition(this.graphics);
            this.handleClick(pos.x, pos.y);
        });

        this.draw();
    }

    public handleClick(clickX: number, clickY: number) {
        for (const lake of this.lakes) {
            const dx = (clickX - lake.x) / lake.rx;
            const dy = (clickY - lake.y) / lake.ry;
            if (dx * dx + dy * dy <= 1) {
                lake.ripples.push({
                    x: clickX,
                    y: clickY,
                    radius: lake.pixelSize,
                    maxRadius: 36, // Small, subtle ripple size
                    alpha: 0.9,
                });
                this.needsRedraw = true;
            }
        }
    }

    public update() {
        let hasActiveRipples = false;

        for (const lake of this.lakes) {
            for (let i = lake.ripples.length - 1; i >= 0; i--) {
                const r = lake.ripples[i];
                r.radius += 0.9; // Gentle expansion speed
                r.alpha = 1 - r.radius / r.maxRadius;
                if (r.alpha <= 0) {
                    lake.ripples.splice(i, 1);
                } else {
                    hasActiveRipples = true;
                }
            }
        }

        // Only redraw if a ripple is animating or just finished
        if (hasActiveRipples || this.needsRedraw) {
            this.draw();
            this.needsRedraw = false;
        }
    }

    private draw() {
        this.graphics.clear();

        for (const lake of this.lakes) {
            const p = lake.pixelSize;
            const startX = Math.floor((lake.x - lake.rx) / p) * p;
            const endX = Math.ceil((lake.x + lake.rx) / p) * p;
            const startY = Math.floor((lake.y - lake.ry) / p) * p;
            const endY = Math.ceil((lake.y + lake.ry) / p) * p;

            // 1. Draw completely static pixelated lake body
            for (let y = startY; y <= endY; y += p) {
                for (let x = startX; x <= endX; x += p) {
                    const dx = (x - lake.x) / lake.rx;
                    const dy = (y - lake.y) / lake.ry;
                    const dist = dx * dx + dy * dy;

                    if (dist <= 1) {
                        let color = 0x2d6f9e; // deep water center
                        if (dist > 0.78) {
                            color = 0x5bb5b0; // shallow shoreline
                        } else if (dist > 0.45) {
                            color = 0x3b8fb8; // mid water
                        }

                        this.graphics.rect(x, y, p, p).fill({ color });
                    }
                }
            }

            // 2. Draw small pixelated click waves (only when clicked)
            for (const r of lake.ripples) {
                const steps = Math.max(10, Math.floor((r.radius * Math.PI * 2) / (p * 1.4)));
                for (let s = 0; s < steps; s++) {
                    const angle = (s / steps) * Math.PI * 2;
                    const rx = Math.round((r.x + Math.cos(angle) * r.radius) / p) * p;
                    const ry = Math.round((r.y + Math.sin(angle) * r.radius) / p) * p;

                    const ldx = (rx - lake.x) / lake.rx;
                    const ldy = (ry - lake.y) / lake.ry;
                    if (ldx * ldx + ldy * ldy <= 0.95) {
                        this.graphics.rect(rx, ry, p, p).fill({ color: 0xebfcff, alpha: r.alpha });
                    }
                }
            }
        }
    }
}
