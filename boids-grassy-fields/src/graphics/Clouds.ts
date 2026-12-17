import * as PIXI from 'pixi.js';

interface Cloud {
    x: number;
    y: number;
    speed: number;
    pixelSize: number;
    blocks: { dx: number; dy: number; isRim: boolean }[];
}

export class CloudsLayer {
    public container: PIXI.Container;
    private graphics: PIXI.Graphics;
    private clouds: Cloud[] = [];
    private width: number;
    private height: number;

    constructor(width: number, height: number) {
        this.width = width;
        this.height = height;

        this.container = new PIXI.Container();
        this.graphics = new PIXI.Graphics();
        this.container.addChild(this.graphics);

        // Keep clouds non-interactive so clicks pass through to lakes/grass
        this.container.eventMode = 'none';

        // Spawn a mix of larger puffy clouds and small satellite cloudlets
        const cloudCount = 7;
        for (let i = 0; i < cloudCount; i++) {
            this.clouds.push(this.createCloud(Math.random() * width));
        }

        this.draw();
    }

    private createCloud(startX: number): Cloud {
        const pixelSize = 10; // Chunky pixelated look
        const blocks: { dx: number; dy: number; isRim: boolean }[] = [];

        // Generate a random number of overlapping puffs (2 to 6)
        const isSmallCloudlet = Math.random() < 0.25; // 25% chance for a tiny cloudlet
        const puffCount = isSmallCloudlet ? 2 : 3 + Math.floor(Math.random() * 4);
        const puffs: { ox: number; oy: number; r: number }[] = [];

        // Start with a main center puff
        const mainRadius = isSmallCloudlet ? 1.8 + Math.random() * 0.8 : 2.8 + Math.random() * 1.6;
        puffs.push({ ox: 0, oy: 0, r: mainRadius });

        // Chain additional random puffs outward from existing puffs so they stay connected
        for (let i = 1; i < puffCount; i++) {
            const anchor = puffs[Math.floor(Math.random() * puffs.length)];
            const angle = Math.random() * Math.PI * 2;
            const radius = isSmallCloudlet
                ? 1.2 + Math.random() * 0.8
                : 1.8 + Math.random() * 2.0;

            // Keep distance slightly less than combined radii so they overlap nicely
            const dist = (anchor.r + radius) * (0.45 + Math.random() * 0.25);

            puffs.push({
                ox: anchor.ox + Math.cos(angle) * dist,
                oy: anchor.oy + Math.sin(angle) * dist,
                r: radius,
            });
        }

        const filled = new Set<string>();
        for (const puff of puffs) {
            const ceilR = Math.ceil(puff.r);
            for (let y = -ceilR; y <= ceilR; y++) {
                for (let x = -ceilR; x <= ceilR; x++) {
                    if (x * x + y * y <= puff.r * puff.r) {
                        const dx = Math.round(x + puff.ox);
                        const dy = Math.round(y + puff.oy);
                        filled.add(`${dx},${dy}`);
                    }
                }
            }
        }

        // Detect outer edge pixels for the soft rim
        for (const key of filled) {
            const [dx, dy] = key.split(',').map(Number);
            const hasAllNeighbors =
                filled.has(`${dx + 1},${dy}`) &&
                filled.has(`${dx - 1},${dy}`) &&
                filled.has(`${dx},${dy + 1}`) &&
                filled.has(`${dx},${dy - 1}`);

            blocks.push({ dx, dy, isRim: !hasAllNeighbors });
        }

        return {
            x: startX,
            y: 60 + Math.random() * (this.height - 120),
            speed: 1.0 + Math.random() * 1.2, // Fast, lively drift
            pixelSize,
            blocks,
        };
    }

    public update() {
        for (let i = 0; i < this.clouds.length; i++) {
            this.clouds[i].x += this.clouds[i].speed;

            // Regenerate a brand-new random shape when looping back
            if (this.clouds[i].x > this.width + 220) {
                this.clouds[i] = this.createCloud(-220);
            }
        }

        this.draw();
    }

    private draw() {
        this.graphics.clear();

        // Offset down-right to match the shadow angle in your reference image
        const shadowOffsetX = 18;
        const shadowOffsetY = 26;

        // 1. Draw all grounded shadows first (so they stay underneath the clouds)
        for (const cloud of this.clouds) {
            const p = cloud.pixelSize;
            const baseX = Math.round(cloud.x / p) * p;
            const baseY = Math.round(cloud.y / p) * p;

            for (const b of cloud.blocks) {
                this.graphics
                    .rect(baseX + b.dx * p + shadowOffsetX, baseY + b.dy * p + shadowOffsetY, p, p)
                    .fill({ color: 0x163847, alpha: 0.22 });
            }
        }

        // 2. Draw the puffy pixelated clouds (bright inner body + soft tinted rim)
        for (const cloud of this.clouds) {
            const p = cloud.pixelSize;
            const baseX = Math.round(cloud.x / p) * p;
            const baseY = Math.round(cloud.y / p) * p;

            for (const b of cloud.blocks) {
                const color = b.isRim ? 0xe8f6fc : 0xffffff;
                const alpha = b.isRim ? 0.85 : 0.92;
                this.graphics
                    .rect(baseX + b.dx * p, baseY + b.dy * p, p, p)
                    .fill({ color, alpha });
            }
        }
    }
}
