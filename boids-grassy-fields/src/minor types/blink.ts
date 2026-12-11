import { Vector } from '../auxilliary files/vector';
import { Settings } from '../settings';


export type Blink = {
    position: Vector,
    lifetime: number
}

export const createBlink = (position: Vector): Blink => { return { position: position, lifetime: Settings.INSECT_BLINK_DURATION }; }