import { Vector } from "./vector";
import { Rectangle } from "pixi.js";

export const lerp = (start: number, end: number, amt: number) => start + (end - start) * amt;

export const lerpAngle = (start: number, end: number, amt: number) => {
    let delta = end - start;

    // Normalize the delta to take the shortest path across the boundary
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;

    return start + delta * amt;
};

export function randomEntry<Type>(array: Array<Type>): Type {
    const noOfElements = array.length;
    return array[Math.floor(Math.random() * noOfElements)]
}

export type ColorComponents = {
    r: number;
    g: number;
    b: number;
}

export const getColorComponents = (color: string): ColorComponents => {
    const r = (parseInt(color.slice(1, 3), 16)) & 255;
    const g = (parseInt(color.slice(3, 5), 16)) & 255;
    const b = (parseInt(color.slice(5, 7), 16)) & 255;
    return { r, g, b };
}

export const mixColors = (color1: ColorComponents, color2: ColorComponents, mixRatio: number): ColorComponents => {
    // Mix the original color and blink color based on the mix ratio
    const r = Math.round(color1.r + (color2.r - color1.r) * mixRatio);
    const g = Math.round(color1.g + (color2.g - color1.g) * mixRatio);
    const b = Math.round(color1.b + (color2.b - color1.b) * mixRatio);

    return { r, g, b };
}

export const randomPosOutsideRectangle = (rect: Rectangle): Vector => {
    const random1 = Math.random();
    const random2 = Math.random();
    const distanceOutside = 20; // Distance outside the rectangle to place the point

    switch (Math.floor(random1 * 4)) {
        case 0: // Left
            return new Vector(-distanceOutside, random2 * rect.height);
        case 1: // Right
            return new Vector(rect.width + distanceOutside, random2 * rect.height);
        case 2: // Top
            return new Vector(random2 * rect.width, -distanceOutside);
        case 3: // Bottom
            return new Vector(random2 * rect.width, rect.height + distanceOutside);
        default:
            return new Vector(-distanceOutside, random2 * rect.height); // Default to left if something goes wrong
    }
}