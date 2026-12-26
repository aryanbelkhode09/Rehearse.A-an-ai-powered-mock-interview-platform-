"use client";

export interface Point3D {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface VisionEvaluation {
  faceCount: number;
  eyeContact: number;
  posture: number;
  gestures: number;
  faceDetectedPct: number;
  lookingAway: boolean;
  lookingDirection: "center" | "side" | "down" | "up" | "missing";
  slouching: boolean;
  postureIssue: string | null;
  handsDetected: number;
  gestureState: "neutral" | "steady" | "expressive" | "fidgeting" | "face_touch";
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
  shoulderTiltDeg: number;
  statusLabel: string;
  tip: string;
}

export interface PrevHandState {
  centers: Array<{ x: number; y: number }>;
}

export function clampScore(v: number, min = 15, max = 99): number {
  return Math.round(Math.max(min, Math.min(max, v)));
}

/** Exponential moving average helper for stable, jitter-free scores */
export function ema(prev: number | null, next: number, alpha = 0.35): number {
  if (prev === null || Number.isNaN(prev)) return next;
  return prev * (1 - alpha) + next * alpha;
}

function eyeAspectRatio(
  outer: Point3D,
  inner: Point3D,
  top: Point3D,
  bottom: Point3D
): number {
  const w = Math.max(0.001, Math.hypot(inner.x - outer.x, inner.y - outer.y));
  const h = Math.hypot(bottom.x - top.x, bottom.y - top.y);
  return h / w;
}

function irisOffset(
  outer: Point3D,
  inner: Point3D,
  top: Point3D,
  bottom: Point3D,
  iris: Point3D
): { x: number; y: number } {
  const minX = Math.min(outer.x, inner.x);
  const spanX = Math.max(0.004, Math.abs(inner.x - outer.x));
  const rx = (iris.x - minX) / spanX - 0.5;

  const minY = Math.min(top.y, bottom.y);
  const spanY = Math.max(0.002, Math.abs(bottom.y - top.y));
  const ry = (iris.y - minY) / spanY - 0.5;
  return { x: rx, y: ry };
}

/**
 * High-accuracy MediaPipe landmark scorer shared by the live interview room
 * and the Soft-Skill Bot webcam coach.
 *
 * Uses:
 * - Both-eye iris tracking (landmarks 468 & 473) with EAR blink filtering
 * - Scale-invariant 3D head pose ratios (yaw, pitch, roll in degrees)
 * - Visibility-checked PoseLandmarker shoulders/head (tilt, slouch ratio, centering)
 * - Dual-hand 21-point HandLandmarker (palm-normalized speed & face-touch check)
 */
export function evaluateVisionLandmarks(
  faces: Point3D[][],
  poses: Point3D[][],
  hands: Point3D[][],
  prevHandState: PrevHandState | null
): { evaluation: VisionEvaluation; nextHandState: PrevHandState } {
  const faceCount = faces.length;
  let yawDeg = 0;
  let pitchDeg = 0;
  let rollDeg = 0;
  let eyeContact = 0;
  let lookingAway = false;
  let lookingDirection: VisionEvaluation["lookingDirection"] = "center";
  let faceBox: { minX: number; maxX: number; minY: number; maxY: number } | null = null;

  if (faceCount === 0) {
    lookingDirection = "missing";
    eyeContact = 15;
  } else if (faceCount >= 2) {
    lookingDirection = "side";
    eyeContact = 42;
  } else {
    const lm = faces[0];
    const nose = lm[1];
    const leftCheek = lm[234];
    const rightCheek = lm[454];
    const forehead = lm[10];
    const chin = lm[152];
    const lEyeOuter = lm[33];
    const lEyeInner = lm[133];
    const rEyeInner = lm[362];
    const rEyeOuter = lm[263];
    const lEyeTop = lm[159];
    const lEyeBot = lm[145];
    const rEyeTop = lm[386];
    const rEyeBot = lm[374];

    faceBox = {
      minX: Math.min(leftCheek.x, rightCheek.x),
      maxX: Math.max(leftCheek.x, rightCheek.x),
      minY: forehead.y,
      maxY: chin.y,
    };

    // Head Yaw (approximate degrees: 0 = straight into camera)
    const cheekSpan = Math.max(0.04, Math.abs(rightCheek.x - leftCheek.x));
    const yawRatio = (nose.x - faceBox.minX) / cheekSpan - 0.5;
    yawDeg = Math.round(yawRatio * 105 * 10) / 10;

    // Head Pitch (approximate degrees: positive = looking down, negative = up)
    const faceHeight = Math.max(0.04, Math.abs(chin.y - forehead.y));
    const pitchRatio = (nose.y - forehead.y) / faceHeight - 0.57;
    pitchDeg = Math.round(pitchRatio * 110 * 10) / 10;

    // Head Roll (eye-line tilt in degrees)
    const dxEye = rEyeOuter.x - lEyeOuter.x;
    const dyEye = rEyeOuter.y - lEyeOuter.y;
    rollDeg = Math.round((Math.atan2(dyEye, dxEye) * 180) / Math.PI * 10) / 10;

    // Blink filter via Eye Aspect Ratio (ignore iris offset during natural blink)
    const lEar = eyeAspectRatio(lEyeOuter, lEyeInner, lEyeTop, lEyeBot);
    const rEar = eyeAspectRatio(rEyeOuter, rEyeInner, rEyeTop, rEyeBot);
    const eyesOpen = lEar > 0.14 && rEar > 0.14;

    // Dual-eye iris gaze offset
    let irisX = 0;
    let irisY = 0;
    if (eyesOpen && lm.length > 473) {
      const lOff = irisOffset(lEyeOuter, lEyeInner, lEyeTop, lEyeBot, lm[468]);
      const rOff = irisOffset(rEyeOuter, rEyeInner, rEyeTop, rEyeBot, lm[473]);
      irisX = (Math.abs(lOff.x) + Math.abs(rOff.x)) / 2;
      irisY = (Math.abs(lOff.y) + Math.abs(rOff.y)) / 2;
    }

    const awayByYaw = Math.abs(yawDeg) > 17;
    const awayByPitchDown = pitchDeg > 16;
    const awayByPitchUp = pitchDeg < -20;
    const awayByIris = eyesOpen && (irisX > 0.21 || irisY > 0.34);

    lookingAway = awayByYaw || awayByPitchDown || awayByPitchUp || awayByIris;
    if (lookingAway) {
      lookingDirection = awayByPitchDown
        ? "down"
        : awayByPitchUp
        ? "up"
        : "side";
      eyeContact = clampScore(
        68 - Math.abs(yawDeg) * 1.4 - Math.abs(pitchDeg) * 1.15 - irisX * 65 - irisY * 30,
        18,
        58
      );
    } else {
      lookingDirection = "center";
      eyeContact = clampScore(
        98 - Math.abs(yawDeg) * 0.9 - Math.abs(pitchDeg) * 0.7 - irisX * 42 - Math.abs(rollDeg) * 0.35,
        74,
        99
      );
    }
  }

  // Body Posture (scale-invariant PoseLandmarker shoulder/head geometry)
  let posture = faceCount === 1 ? 80 : 40;
  let slouching = false;
  let postureIssue: string | null = null;
  let shoulderTiltDeg = 0;

  const p = poses[0];
  if (p && p.length > 12) {
    const nose = p[0];
    const lSh = p[11];
    const rSh = p[12];
    const shouldersVisible =
      (lSh.visibility === undefined || lSh.visibility > 0.4) &&
      (rSh.visibility === undefined || rSh.visibility > 0.4);

    if (shouldersVisible) {
      const shoulderWidth = Math.max(0.08, Math.hypot(rSh.x - lSh.x, rSh.y - lSh.y));
      const tiltRad = Math.atan2(lSh.y - rSh.y, Math.abs(rSh.x - lSh.x));
      shoulderTiltDeg = Math.round(Math.abs((tiltRad * 180) / Math.PI) * 10) / 10;

      // Scale-invariant upright neck ratio: vertical gap / shoulder width
      const shoulderMidY = (lSh.y + rSh.y) / 2;
      const shoulderMidX = (lSh.x + rSh.x) / 2;
      const neckRatio = (shoulderMidY - nose.y) / shoulderWidth;
      const centerDrift = Math.abs(shoulderMidX - 0.5);

      const tilted = shoulderTiltDeg > 7.5;
      const slouched = neckRatio < 0.44;
      const offCenter = centerDrift > 0.17;
      const headTilted = Math.abs(rollDeg) > 12;

      slouching = tilted || slouched || offCenter || headTilted;
      if (slouched) postureIssue = "Sit upright — head is leaning forward/down";
      else if (tilted) postureIssue = "Level your shoulders symmetrically";
      else if (offCenter) postureIssue = "Re-center your shoulders in the frame";
      else if (headTilted) postureIssue = "Keep your head upright and level";

      let score = 97;
      score -= Math.max(0, shoulderTiltDeg - 2) * 3.1;
      if (neckRatio < 0.56) score -= (0.56 - neckRatio) * 115;
      score -= Math.max(0, centerDrift - 0.06) * 120;
      score -= Math.max(0, Math.abs(rollDeg) - 5) * 1.4;
      posture = clampScore(score, 32, 98);
    } else if (faceCount === 1) {
      // Shoulders out of view: evaluate head levelness + vertical centering
      const centerPenalty = Math.abs((faceBox ? (faceBox.minX + faceBox.maxX) / 2 : 0.5) - 0.5) * 85;
      const rollPenalty = Math.max(0, Math.abs(rollDeg) - 5) * 2.1;
      posture = clampScore(88 - centerPenalty - rollPenalty, 45, 92);
      if (Math.abs(rollDeg) > 12) {
        slouching = true;
        postureIssue = "Step back slightly so your shoulders are visible";
      }
    }
  }

  // Hand Gestures (dual-hand palm-normalized velocity + face-touch check)
  const handsDetected = hands.length;
  let gestures = 76; // Neutral baseline (typing/listening without hands shouldn't penalize)
  let gestureState: VisionEvaluation["gestureState"] = "neutral";
  const nextCenters: Array<{ x: number; y: number }> = [];

  if (handsDetected > 0) {
    let totalNormSpeed = 0;
    let touchingFace = false;

    hands.forEach((handLm, idx) => {
      const wrist = handLm[0];
      const midMcp = handLm[9];
      const palmSize = Math.max(0.03, Math.hypot(midMcp.x - wrist.x, midMcp.y - wrist.y));
      nextCenters.push({ x: wrist.x, y: wrist.y });

      // Detect fidgeting/face-touching (hand hovering over face bounding box)
      if (faceBox) {
        const indexTip = handLm[8];
        if (
          indexTip.x >= faceBox.minX - 0.03 &&
          indexTip.x <= faceBox.maxX + 0.03 &&
          indexTip.y >= faceBox.minY - 0.02 &&
          indexTip.y <= faceBox.maxY + 0.03
        ) {
          touchingFace = true;
        }
      }

      const prev = prevHandState?.centers?.[idx];
      if (prev) {
        totalNormSpeed += Math.hypot(wrist.x - prev.x, wrist.y - prev.y) / palmSize;
      }
    });

    const avgNormSpeed = totalNormSpeed / handsDetected;
    if (touchingFace) {
      gestureState = "face_touch";
      gestures = 56;
    } else if (avgNormSpeed > 2.3) {
      gestureState = "fidgeting";
      gestures = 62;
    } else if (avgNormSpeed >= 0.22) {
      gestureState = "expressive";
      gestures = 94;
    } else {
      gestureState = "steady";
      gestures = 86;
    }
  }

  let statusLabel = "Aligned · Great Presence";
  let tip = "Strong eye contact, upright posture, and natural framing!";
  if (faceCount === 0) {
    statusLabel = "No Face Detected";
    tip = "Sit centered in front of the camera with clear front lighting.";
  } else if (faceCount >= 2) {
    statusLabel = "Multiple Faces!";
    tip = "Only the candidate should be visible inside the frame.";
  } else if (lookingAway) {
    statusLabel = `Looking ${lookingDirection === "down" ? "Down" : lookingDirection === "up" ? "Up" : "Away"}`;
    tip = "Bring your gaze back toward the webcam lens to project confidence.";
  } else if (slouching && postureIssue) {
    statusLabel = "Check Posture";
    tip = `${postureIssue}.`;
  } else if (gestureState === "face_touch") {
    statusLabel = "Avoid Face Touching";
    tip = "Keep hands below chin level — open gestures communicate calm confidence.";
  } else if (gestureState === "fidgeting") {
    statusLabel = "Fast Hand Motion";
    tip = "Slow your hand movement slightly so gestures look deliberate.";
  } else if (gestureState === "expressive") {
    statusLabel = "Great Gestures";
    tip = "Purposeful, natural hand gestures reinforce clarity!";
  }

  return {
    evaluation: {
      faceCount,
      eyeContact,
      posture,
      gestures,
      faceDetectedPct: faceCount === 1 ? 100 : 0,
      lookingAway,
      lookingDirection,
      slouching,
      postureIssue,
      handsDetected,
      gestureState,
      yawDeg,
      pitchDeg,
      rollDeg,
      shoulderTiltDeg,
      statusLabel,
      tip,
    },
    nextHandState: { centers: nextCenters },
  };
}
