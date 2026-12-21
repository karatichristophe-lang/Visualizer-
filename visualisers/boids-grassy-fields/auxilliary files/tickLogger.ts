export class TickLogger {
    private tickCount = 0;
    constructor(private interval: number, public enabled = false) { }

    public tick() {
        this.tickCount++;
    }

    public log(message: () => string) {
        if (this.enabled && this.tickCount % this.interval === 0) {
            console.log(`[Tick ${this.tickCount}] ${message()}`);
        }
    }
}