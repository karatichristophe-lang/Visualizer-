export class Vector {
    public x: number;
    public y: number;

    constructor(x: number, y: number) {
        this.x = x;
        this.y = y;
    }

    get length(): number {
        return Math.sqrt(this.x * this.x + this.y * this.y);
    }

    normalize(): void {
        const len = this.length; // cache length to avoid it changing between calls
        if (len === 0) {
            return; // cannot normalize a zero-length vector
        }

        this.x /= len;
        this.y /= len;
    }

    add(other: Vector): void {
        this.x += other.x;
        this.y += other.y;
    }

    sub(other: Vector): void {
        this.x -= other.x;
        this.y -= other.y;
    }

    scale(scalar: number): void {
        this.x *= scalar;
        this.y *= scalar;
    }

    limit(maxLength: number): void {
        if (this.length > maxLength) {
            this.normalize();
            this.scale(maxLength);
        }
    }

    toString(): string {
        return `Vector(x: ${this.x}, y: ${this.y})`;
    }
}

export function vectorDistance(v1: Vector, v2: Vector): number {
    const dx = v1.x - v2.x;
    const dy = v1.y - v2.y;
    return Math.sqrt(dx * dx + dy * dy);
}

export function vectorAdd(v1: Vector, v2: Vector): Vector {
    return new Vector(v1.x + v2.x, v1.y + v2.y);
}


export function vectorSub(v1: Vector, v2: Vector): Vector {
    return new Vector(v1.x - v2.x, v1.y - v2.y);
}


export function randomVector(): Vector {
    // Generate a random angle between 0 and 2π
    const angle = Math.random() * Math.PI * 2;
    // Create the random direction vector
    const x = Math.cos(angle);
    const y = Math.sin(angle);

    const vector = new Vector(x, y);
    vector.normalize();

    return vector;
}

export function zeroVector(): Vector {
    return new Vector(0, 0);
}