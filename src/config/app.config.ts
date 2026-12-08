const baseUri = new URL('.', document.baseURI);

export const APP_CONFIG = {
  mediaPipe: {
    modelUrl: new URL('mediapipe/models/hand_landmarker.task', baseUri).href,
    wasmBaseUrl: new URL('mediapipe/wasm', baseUri).href,
  },
  camera: {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 30, max: 60 },
    facingMode: 'user',
  },
  dot: {
    sizePx: 16,
    color: '#ffe3b2',
    smoothingTauSeconds: 0.04,
    fadeTauSeconds: 0.12,
  },
} as const;
