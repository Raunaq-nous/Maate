// ============================================
// Maate Web — The two readers behind the camera
// One reads print, one finds a face and a hand. Both run on the phone, from our own files.
// ============================================

import type { Word } from './pack';
import type { Point, Sight } from './vision';

const FILES = '/vision/lib';

export interface PrintReader {
  read: (picture: HTMLCanvasElement) => Promise<Word[]>;
  close: () => void;
}

export async function printReader(): Promise<PrintReader> {
  const { createWorker, PSM } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    workerPath: `${FILES}/worker.min.js`,
    // Our server rules allow no scripts made on the spot
    workerBlobURL: false,
    corePath: FILES,
    langPath: FILES,
  });
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
  return {
    read: async (picture) => {
      const { data } = await worker.recognize(picture, { rotateAuto: true }, { blocks: true });
      return (data.blocks ?? [])
        .flatMap((b) => b.paragraphs)
        .flatMap((p) => p.lines)
        .flatMap((l) => l.words)
        .map((w) => ({ text: w.text, confidence: w.confidence }));
    },
    close: () => void worker.terminate(),
  };
}

export interface HandReader {
  see: (video: HTMLVideoElement, at: number) => Sight;
  close: () => void;
}

const FINGERTIPS = [4, 8, 12];

export async function handReader(): Promise<HandReader> {
  const { FaceDetector, FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
  const files = await FilesetResolver.forVisionTasks(`${FILES}/hands`);
  const [faces, hands] = await Promise.all([
    FaceDetector.createFromOptions(files, {
      baseOptions: { modelAssetPath: '/vision/blaze_face_short_range.tflite' },
      runningMode: 'VIDEO',
    }),
    HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: '/vision/hand_landmarker.task' },
      runningMode: 'VIDEO',
      numHands: 2,
    }),
  ]);
  return {
    see: (video, at) => {
      const { videoWidth: w, videoHeight: h } = video;
      const found = faces.detectForVideo(video, at).detections;
      // The biggest face is the person in front of the phone
      const face = found
        .filter((f) => f.boundingBox && f.keypoints[3])
        .sort((a, b) => b.boundingBox!.width - a.boundingBox!.width)[0];
      const fingers: Point[] = hands
        .detectForVideo(video, at)
        .landmarks.flatMap((l) => FINGERTIPS.map((i) => ({ x: l[i]!.x * w, y: l[i]!.y * h })));
      return {
        face: face
          ? {
              width: face.boundingBox!.width,
              mouth: { x: face.keypoints[3]!.x * w, y: face.keypoints[3]!.y * h },
            }
          : null,
        fingers,
      };
    },
    close: () => {
      faces.close();
      hands.close();
    },
  };
}
