/** iPhone launch screens (portrait). iOS only uses an image whose size matches the device exactly. */
const DEVICES: [w: number, h: number, dpr: number][] = [
    [440, 956, 3], // 16/17 Pro Max
    [402, 874, 3], // 16/17 Pro, 17
    [420, 912, 3], // Air
    [430, 932, 3], // 14 Pro Max, 15/16 Plus, 15 Pro Max
    [393, 852, 3], // 14 Pro, 15, 15 Pro, 16, 16e
    [428, 926, 3], // 12/13 Pro Max, 14 Plus
    [390, 844, 3], // 12, 13, 14
    [375, 812, 3], // X, XS, 11 Pro, 12/13 mini
    [414, 896, 3], // XS Max, 11 Pro Max
    [414, 896, 2], // XR, 11
    [414, 736, 3], // 8 Plus
    [375, 667, 2], // SE 2/3, 8
];

export const SPLASH_SCREENS = DEVICES.map(([w, h, dpr]) => ({
    w: w * dpr,
    h: h * dpr,
    media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)`,
}));
