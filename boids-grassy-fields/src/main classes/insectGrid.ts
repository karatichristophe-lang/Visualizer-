import { Insect } from "./insect";
import { Settings } from "../settings";
import { Vector } from "../auxilliary files/vector";

const CELL_SIZE = Settings.INSECT_GRID_CELL_SIZE;

export class InsectGrid {

    private grid: Map<string, Insect[]>;

    constructor() {
        this.grid = new Map<string, Insect[]>();
    }

    public addInsect(insect: Insect) {
        const col = Math.floor(insect.position.x / CELL_SIZE);
        const row = Math.floor(insect.position.y / CELL_SIZE);
        const key = this.getKey(col, row);

        let bucket = this.grid.get(key);
        if (!bucket) {
            bucket = [];
            this.grid.set(key, bucket);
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

    public getBucket(position: Vector | string): Insect[] | undefined {
        const key = typeof position === "string" ? position : this.getKeyFromVector(position);
        return this.grid.get(key);
    }

    public getAllInsects(): number {
        let count = 0;
        for (const bucket of this.grid.values()) {
            count += bucket.length;
        }
        return count;
    }
}