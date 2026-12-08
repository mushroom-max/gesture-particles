import { HAND_CONFIG } from '../config';
import { clamp, distance2D, expSmooth, smoothstep } from '../utils/math';
import {
  LANDMARK,
  type DisplayHand,
  type FingerExtensions,
  type Fingertips,
  type HandsFrame,
  type SwipeDirection,
  type TrackedHand,
  type Vec2,
  type Vec3,
} from './handTypes';
import type { ViewportMapper } from './viewportMapper';

interface HandRuntime {
  handedness: TrackedHand['handedness'];
  palm: Vec2;
  timeMs: number;
  velocity: Vec2;
  fist: number;
  /** 该手第一次出现时的手掌长度，用作靠近/远离镜头的会话基准。 */
  spanReference: number;
  spanSmooth: number;
  depthVelocity: number;
  fingerCount: number;
  fingerCandidate: number;
  fingerCandidateSince: number;
  fingerSpread: number;
  palmAngle: number;
}

const FINGERS: ReadonlyArray<
  [mcp: number, pip: number, dip: number, tip: number]
> = [
  [LANDMARK.INDEX_MCP, LANDMARK.INDEX_PIP, LANDMARK.INDEX_DIP, LANDMARK.INDEX_TIP],
  [LANDMARK.MIDDLE_MCP, LANDMARK.MIDDLE_PIP, LANDMARK.MIDDLE_DIP, LANDMARK.MIDDLE_TIP],
  [LANDMARK.RING_MCP, LANDMARK.RING_PIP, LANDMARK.RING_DIP, LANDMARK.RING_TIP],
  [LANDMARK.PINKY_MCP, LANDMARK.PINKY_PIP, LANDMARK.PINKY_DIP, LANDMARK.PINKY_TIP],
];

const PALM_LANDMARKS = [
  LANDMARK.WRIST,
  LANDMARK.INDEX_MCP,
  LANDMARK.MIDDLE_MCP,
  LANDMARK.RING_MCP,
  LANDMARK.PINKY_MCP,
] as const;

/**
 * 把识别层的视频坐标转换为显示坐标，并维护本阶段需要的派生数据。
 * 所有下游（光点、调试、主题）都消费这里的结果。
 */
export class HandStateEstimator {
  private readonly runtimes = new Map<number, HandRuntime>();
  private previousPrimaryPalm: Vec2 | null = null;
  private previousPrimaryAt = 0;

  reset(): void {
    this.runtimes.clear();
    this.previousPrimaryPalm = null;
    this.previousPrimaryAt = 0;
  }

  update(
    trackedHands: readonly TrackedHand[],
    mapper: ViewportMapper,
    nowMs: number,
  ): HandsFrame {
    const hands = trackedHands.map((hand) =>
      this.toDisplayHand(hand, mapper, nowMs),
    );

    const primary = this.pickPrimary(hands, nowMs);
    const twoHandDistance =
      hands.length >= 2 ? measureTwoHands(hands[0], hands[1]) : null;

    let twoHandDepth = 0;
    let twoHandDepthVelocity = 0;
    let twoHandCenter: Vec2 | null = null;

    if (hands.length >= 2) {
      twoHandDepth = (hands[0].palmDepth + hands[1].palmDepth) * 0.5;
      twoHandDepthVelocity =
        (hands[0].palmDepthVelocity + hands[1].palmDepthVelocity) * 0.5;
      twoHandCenter = {
        x: (hands[0].palm.x + hands[1].palm.x) * 0.5,
        y: (hands[0].palm.y + hands[1].palm.y) * 0.5,
      };
    }

    this.cleanupRuntime(nowMs);

    return {
      hands,
      primary,
      twoHandDistance,
      twoHandCenter,
      twoHandDepth,
      twoHandDepthVelocity,
      receivedAt: nowMs,
    };
  }

  private toDisplayHand(
    hand: TrackedHand,
    mapper: ViewportMapper,
    nowMs: number,
  ): DisplayHand {
    const displayLandmarks = hand.landmarks.map((point) =>
      mapper.mapVideoPoint(point),
    );

    const palm = averagePoints([
      displayLandmarks[LANDMARK.WRIST],
      displayLandmarks[LANDMARK.INDEX_MCP],
      displayLandmarks[LANDMARK.MIDDLE_MCP],
      displayLandmarks[LANDMARK.RING_MCP],
      displayLandmarks[LANDMARK.PINKY_MCP],
    ]);

    const fingertips: Fingertips = {
      thumb: displayLandmarks[LANDMARK.THUMB_TIP],
      index: displayLandmarks[LANDMARK.INDEX_TIP],
      middle: displayLandmarks[LANDMARK.MIDDLE_TIP],
      ring: displayLandmarks[LANDMARK.RING_TIP],
      pinky: displayLandmarks[LANDMARK.PINKY_TIP],
    };

    const previous = this.runtimes.get(hand.slot);
    const connected =
      previous !== undefined &&
      previous.handedness === hand.handedness &&
      nowMs - previous.timeMs <= HAND_CONFIG.resetFilterAfterMs;
    const dt = connected
      ? Math.max((nowMs - previous.timeMs) / 1000, 1 / 240)
      : 1 / 30;

    const palmSpan = measurePalmSpan(displayLandmarks, mapper.viewportAspect);
    const spanReference = connected
      ? previous.spanReference
      : Math.max(palmSpan, 1e-4);
    const spanSmooth = connected
      ? expSmooth(
          previous.spanSmooth,
          palmSpan,
          dt,
          HAND_CONFIG.spanSmoothingTauSeconds,
        )
      : palmSpan;
    const rawDepthVelocity = connected
      ? (spanSmooth - previous.spanSmooth) /
        dt /
        Math.max(spanReference, 1e-4)
      : 0;
    const depthVelocity = connected
      ? expSmooth(
          previous.depthVelocity,
          rawDepthVelocity,
          dt,
          HAND_CONFIG.depthVelocitySmoothingTauSeconds,
        )
      : 0;
    const palmDepth = clamp(
      (spanSmooth / Math.max(spanReference, 1e-4) - 1) *
        HAND_CONFIG.palmDepthGain,
      -1,
      1,
    );
    const palmZ = averageLandmarkZ(hand.landmarks, PALM_LANDMARKS);
    const tipDepth = clamp(
      (palmZ - hand.landmarks[LANDMARK.INDEX_TIP].z) * 9,
      -1,
      1,
    );

    const metrics = computeFingerMetrics(
      displayLandmarks,
      hand.landmarks,
      palm,
      palmSpan,
      mapper.videoAspect,
    );
    const rawFist = clamp(1 - metrics.weightedExtension, 0, 1);

    let velocity: Vec2 = { x: 0, y: 0 };
    let fist = rawFist;
    let fingerCount = metrics.rawCount;
    let fingerCandidate = metrics.rawCount;
    let fingerCandidateSince = nowMs;
    let fingerSpread = metrics.spread;
    let palmAngle = metrics.palmAngle;

    if (connected) {
      const instantVx = (palm.x - previous.palm.x) / dt;
      const instantVy = (palm.y - previous.palm.y) / dt;

      velocity = {
        x: expSmooth(
          previous.velocity.x,
          instantVx,
          dt,
          HAND_CONFIG.velocitySmoothingTauSeconds,
        ),
        y: expSmooth(
          previous.velocity.y,
          instantVy,
          dt,
          HAND_CONFIG.velocitySmoothingTauSeconds,
        ),
      };
      fist = expSmooth(
        previous.fist,
        rawFist,
        dt,
        HAND_CONFIG.fistSmoothingTauSeconds,
      );
      fingerSpread = expSmooth(
        previous.fingerSpread,
        metrics.spread,
        dt,
        HAND_CONFIG.fingerSpreadSmoothingTauSeconds,
      );

      fingerCount = previous.fingerCount;
      fingerCandidate = previous.fingerCandidate;
      fingerCandidateSince = previous.fingerCandidateSince;

      if (metrics.rawCount !== previous.fingerCandidate) {
        fingerCandidate = metrics.rawCount;
        fingerCandidateSince = nowMs;
      }

      const candidateStable =
        nowMs - fingerCandidateSince >= HAND_CONFIG.fingerCountConfirmMs;

      if (metrics.rawCount !== previous.fingerCount && candidateStable) {
        fingerCount = metrics.rawCount;
      }

      palmAngle = unwrapAngle(metrics.palmAngle, previous.palmAngle);
    }

    const speed = Math.hypot(velocity.x, velocity.y);
    const direction =
      speed >= HAND_CONFIG.swipeSpeedThreshold
        ? directionFromVelocity(velocity)
        : 'none';

    this.runtimes.set(hand.slot, {
      handedness: hand.handedness,
      palm,
      timeMs: nowMs,
      velocity,
      fist,
      spanReference,
      spanSmooth,
      depthVelocity,
      fingerCount,
      fingerCandidate,
      fingerCandidateSince,
      fingerSpread,
      palmAngle,
    });

    return {
      handedness: hand.handedness,
      score: hand.score,
      landmarks: displayLandmarks,
      palm,
      fingertips,
      fist,
      openness: 1 - fist,
      fingerExtensions: metrics.extensions,
      fingerCount,
      fingerSpread,
      palmAngle,
      palmSpan,
      palmDepth,
      palmDepthVelocity: depthVelocity,
      tipDepth,
      speed,
      direction,
    };
  }

  private pickPrimary(
    hands: readonly DisplayHand[],
    nowMs: number,
  ): DisplayHand | null {
    if (hands.length === 0) {
      return null;
    }

    if (hands.length === 1) {
      const only = hands[0];
      this.previousPrimaryPalm = only.palm;
      this.previousPrimaryAt = nowMs;
      return only;
    }

    const previous = this.previousPrimaryPalm;
    if (
      previous &&
      nowMs - this.previousPrimaryAt <= HAND_CONFIG.resetFilterAfterMs
    ) {
      const nearest = hands
        .map((hand) => ({ hand, distance: distance2D(hand.palm, previous) }))
        .sort((a, b) => a.distance - b.distance)[0];

      if (nearest && nearest.distance <= HAND_CONFIG.primaryKeepRadius) {
        this.previousPrimaryPalm = nearest.hand.palm;
        this.previousPrimaryAt = nowMs;
        return nearest.hand;
      }
    }

    const highestScore = [...hands].sort((a, b) => b.score - a.score)[0];
    this.previousPrimaryPalm = highestScore.palm;
    this.previousPrimaryAt = nowMs;
    return highestScore;
  }

  private cleanupRuntime(nowMs: number): void {
    for (const [slot, runtime] of this.runtimes) {
      if (nowMs - runtime.timeMs > HAND_CONFIG.resetFilterAfterMs * 2) {
        this.runtimes.delete(slot);
      }
    }
  }
}

interface FingerMetrics {
  extensions: FingerExtensions;
  weightedExtension: number;
  rawCount: number;
  spread: number;
  palmAngle: number;
}

function computeFingerMetrics(
  displayLandmarks: readonly Vec2[],
  rawLandmarks: readonly Vec3[],
  palm: Vec2,
  palmSpan: number,
  videoAspect: number,
): FingerMetrics {
  const p3 = (index: number): Vec3 => ({
    x: rawLandmarks[index].x * videoAspect,
    y: rawLandmarks[index].y,
    z: rawLandmarks[index].z * videoAspect,
  });

  const extensions: number[] = [];

  for (const [mcpIndex, pipIndex, dipIndex, tipIndex] of FINGERS) {
    const mcp = p3(mcpIndex);
    const pip = p3(pipIndex);
    const dip = p3(dipIndex);
    const tip = p3(tipIndex);

    const pipAngle = angleBetween3(mcp, pip, tip);
    const dipAngle = angleBetween3(pip, dip, tip);
    const jointExtension =
      1 -
      clamp(
        (Math.PI - pipAngle) / HAND_CONFIG.fingerCurlAngleScale * 0.62 +
          (Math.PI - dipAngle) / HAND_CONFIG.fingerCurlAngleScale * 0.38,
        0,
        1,
      );

    const direct = distance3(mcp, tip);
    const chain =
      distance3(mcp, pip) + distance3(pip, dip) + distance3(dip, tip);
    const ratioExtension = smoothstep(
      HAND_CONFIG.fingerRatioCurl,
      HAND_CONFIG.fingerRatioOpen,
      direct / Math.max(chain, 1e-6),
    );

    extensions.push(
      clamp(jointExtension * 0.58 + ratioExtension * 0.42, 0, 1),
    );
  }

  const thumbTip = displayLandmarks[LANDMARK.THUMB_TIP];
  const indexMcp = displayLandmarks[LANDMARK.INDEX_MCP];
  const thumbReach = distance2D(thumbTip, indexMcp) / Math.max(palmSpan, 1e-4);
  const thumbSpread =
    distance2D(thumbTip, palm) / Math.max(palmSpan, 1e-4);
  const thumbJoint = 1 - clamp(
    (Math.PI - angleBetween3(
      p3(LANDMARK.THUMB_MCP),
      p3(LANDMARK.THUMB_IP),
      p3(LANDMARK.THUMB_TIP),
    )) /
      HAND_CONFIG.fingerCurlAngleScale,
    0,
    1,
  );
  const thumbExtension = clamp(
    smoothstep(
      HAND_CONFIG.thumbSpreadCurl,
      HAND_CONFIG.thumbSpreadOpen,
      thumbSpread,
    ) *
      0.55 +
      smoothstep(HAND_CONFIG.thumbReachCurl, HAND_CONFIG.thumbReachOpen, thumbReach) *
        0.28 +
      thumbJoint * 0.17,
    0,
    1,
  );

  const indexCount = extensions.filter(
    (value) => value >= HAND_CONFIG.fingerExtendedThreshold,
  ).length;
  const allFourOpen = indexCount === 4;
  const rawCount =
    allFourOpen && thumbExtension >= HAND_CONFIG.thumbExtendedThreshold
      ? 5
      : indexCount;

  const extendedTips = [
    displayLandmarks[LANDMARK.INDEX_TIP],
    displayLandmarks[LANDMARK.MIDDLE_TIP],
    displayLandmarks[LANDMARK.RING_TIP],
    displayLandmarks[LANDMARK.PINKY_TIP],
  ].filter((_, index) => extensions[index] >= 0.42);

  let fanSpread = 0;

  if (extendedTips.length >= 2) {
    const angles = extendedTips.map((tip) =>
      Math.atan2(tip.y - palm.y, tip.x - palm.x),
    );
    fanSpread = clamp(
      (Math.max(...angles) - Math.min(...angles) - 0.16) / 0.92,
      0,
      1,
    );
  }

  const tipSpan =
    distance2D(
      displayLandmarks[LANDMARK.INDEX_TIP],
      displayLandmarks[LANDMARK.PINKY_TIP],
    ) / Math.max(palmSpan, 1e-4);
  const spanSpread = clamp(
    (tipSpan - HAND_CONFIG.fingerSpanTogether) /
      (HAND_CONFIG.fingerSpanWide - HAND_CONFIG.fingerSpanTogether),
    0,
    1,
  );
  const spread = clamp(fanSpread * 0.55 + spanSpread * 0.45, 0, 1);

  const weightedExtension =
    (extensions[0] +
      extensions[1] +
      extensions[2] +
      extensions[3] +
      thumbExtension * 0.5) /
    4.5;
  const wrist = displayLandmarks[LANDMARK.WRIST];
  const middleMcp = displayLandmarks[LANDMARK.MIDDLE_MCP];
  const palmAngle = Math.atan2(middleMcp.y - wrist.y, middleMcp.x - wrist.x);

  return {
    extensions: {
      thumb: thumbExtension,
      index: extensions[0],
      middle: extensions[1],
      ring: extensions[2],
      pinky: extensions[3],
    },
    weightedExtension,
    rawCount,
    spread,
    palmAngle,
  };
}

/**
 * 屏幕归一化距离，不再乘宽高比。
 * 手势只看“两只手在画面上拉开了多少”，竖屏和横屏的阈值才一致。
 */
function measureTwoHands(first: DisplayHand, second: DisplayHand): number {
  const dx = first.palm.x - second.palm.x;
  const dy = first.palm.y - second.palm.y;

  return Math.hypot(dx, dy);
}

function averagePoints(points: readonly Vec2[]): Vec2 {
  let x = 0;
  let y = 0;

  for (const point of points) {
    x += point.x;
    y += point.y;
  }

  return {
    x: x / points.length,
    y: y / points.length,
  };
}

/**
 * 手掌尺度取“手腕 + 四个掌指关节点”两两距离的最大值。
 * 比只量 wrist→middleMCP 更不容易被掌心朝向影响，适合作为靠近镜头的基准。
 */
function measurePalmSpan(
  landmarks: readonly Vec2[],
  viewportAspect: number,
): number {
  let max = 0;

  for (let i = 0; i < PALM_LANDMARKS.length; i += 1) {
    const a = landmarks[PALM_LANDMARKS[i]];

    for (let j = i + 1; j < PALM_LANDMARKS.length; j += 1) {
      const b = landmarks[PALM_LANDMARKS[j]];
      const distance = Math.hypot(
        (a.x - b.x) * viewportAspect,
        a.y - b.y,
      );

      if (distance > max) {
        max = distance;
      }
    }
  }

  return Math.max(max, 1e-4);
}

function averageLandmarkZ(
  landmarks: readonly Vec3[],
  indices: readonly number[],
): number {
  let sum = 0;

  for (const index of indices) {
    sum += landmarks[index]?.z ?? 0;
  }

  return sum / Math.max(indices.length, 1);
}

function distance3(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function angleBetween3(a: Vec3, b: Vec3, c: Vec3): number {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const abz = a.z - b.z;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const cbz = c.z - b.z;
  const abLength = Math.hypot(abx, aby, abz);
  const cbLength = Math.hypot(cbx, cby, cbz);

  if (abLength < 1e-6 || cbLength < 1e-6) {
    return Math.PI;
  }

  const cosine = clamp(
    (abx * cbx + aby * cby + abz * cbz) / (abLength * cbLength),
    -1,
    1,
  );

  return Math.acos(cosine);
}

/** 把 -π..π 的角度展开到连续值，避免手掌旋转时跳变。 */
function unwrapAngle(angle: number, previous: number): number {
  let result = angle;

  while (result - previous > Math.PI) {
    result -= Math.PI * 2;
  }

  while (result - previous < -Math.PI) {
    result += Math.PI * 2;
  }

  return result;
}

function directionFromVelocity(velocity: Vec2): SwipeDirection {
  if (Math.abs(velocity.x) >= Math.abs(velocity.y)) {
    return velocity.x >= 0 ? 'right' : 'left';
  }

  return velocity.y >= 0 ? 'down' : 'up';
}
