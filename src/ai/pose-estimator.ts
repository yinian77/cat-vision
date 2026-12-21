import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import { decode } from 'jpeg-js';
import { InferenceSession, Tensor } from 'onnxruntime-react-native';

/**
 * 猫脸关键点 + 正面姿态判定（路线 A：YOLOv8-pose 关键点模型）。
 *
 * 模型来自 HuggingFace Isa0/cat-detection，基于 Kaggle crawford/cat-dataset 的 9 点标注：
 *   0 左眼  1 右眼  2 嘴(当鼻子)  3/4/5 左耳三点(根/顶点/根)  6/7/8 右耳三点(根/顶点/根)
 *
 * 输入：整图直接拉伸到 224×224（RGB，/255），输出：[1, 18] = 9 个归一化 (x, y)。
 * 该模型会同时给出猫脸框附近的关键点，所以本阶段先不单独做检测模型。
 */

const INPUT_SIZE = 224;

const LEFT_EYE = 0;
const RIGHT_EYE = 1;
const NOSE = 2;
const LEFT_EAR_TIP = 4;
const RIGHT_EAR_TIP = 7;

export type CatPoseLabel = 'front' | 'left' | 'right' | 'up' | 'down' | 'unknown';

export interface CatPoseResult {
  ok: boolean;
  label: CatPoseLabel;
  reasons: string[];
  landmarks: { x: number; y: number }[];
  rollDeg: number;
  yawOffset: number;
  pitchRatio: number;
}

export interface ImageSize {
  width: number;
  height: number;
}

// Metro 默认不把 .onnx / .data 当资源，已在 metro.config.js 的 assetExts 中放行。
// eslint-disable-next-line @typescript-eslint/no-require-imports
const MODEL_ASSET = require('../../assets/models/cat_landmark_model.onnx');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const MODEL_DATA_ASSET = require('../../assets/models/cat_landmark_model.onnx.data');

const MODEL_FILENAME = 'cat_landmark_model.onnx';
const MODEL_DATA_FILENAME = 'cat_landmark_model.onnx.data';

let sessionPromise: Promise<InferenceSession> | null = null;

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** 把打包进 App 的模型资源复制到 document/models 下，保持 .onnx 与 .onnx.data 同目录同名。 */
async function ensureModelFiles(): Promise<string> {
  const dir = new Directory(Paths.document, 'models');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }

  const copyAsset = async (moduleId: number, filename: string): Promise<string> => {
    const asset = Asset.fromModule(moduleId);
    await asset.downloadAsync();
    if (!asset.localUri) {
      throw new Error(`无法加载模型资源：${filename}`);
    }
    const source = new File(asset.localUri);
    const dest = new File(dir, filename);
    if (dest.exists && dest.size === source.size) {
      return dest.uri;
    }
    await source.copy(dest, { overwrite: true });
    return dest.uri;
  };

  // 外部权重数据必须先于会话创建就位。
  await copyAsset(MODEL_DATA_ASSET, MODEL_DATA_FILENAME);
  return copyAsset(MODEL_ASSET, MODEL_FILENAME);
}

async function getSession(): Promise<InferenceSession> {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const modelPath = await ensureModelFiles();
      return InferenceSession.create(modelPath);
    })().catch((error: unknown) => {
      sessionPromise = null;
      throw error;
    });
  }
  return sessionPromise;
}

/** 图片 → 224×224 RGB /255 的 NCHW Float32 张量，与训练/官方 main.py 预处理一致。 */
async function imageToTensor(uri: string): Promise<Tensor> {
  const context = ImageManipulator.ImageManipulator.manipulate(uri);
  context.resize({ width: INPUT_SIZE, height: INPUT_SIZE });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({
    format: ImageManipulator.SaveFormat.JPEG,
    compress: 1,
    base64: true,
  });

  if (!saved.base64) {
    throw new Error('无法读取图片数据');
  }

  const raw = decode(base64ToBytes(saved.base64), { useTArray: true });
  const area = INPUT_SIZE * INPUT_SIZE;
  const data = new Float32Array(area * 3);
  for (let i = 0; i < area; i += 1) {
    const offset = i * 4;
    data[i] = raw.data[offset] / 255;
    data[area + i] = raw.data[offset + 1] / 255;
    data[area * 2 + i] = raw.data[offset + 2] / 255;
  }

  return new Tensor('float32', data, [1, 3, INPUT_SIZE, INPUT_SIZE]);
}

function unknownResult(reason: string, landmarks: { x: number; y: number }[] = []): CatPoseResult {
  return {
    ok: false,
    label: 'unknown',
    reasons: [reason],
    landmarks,
    rollDeg: 0,
    yawOffset: 0,
    pitchRatio: 0,
  };
}

/**
 * 用 9 个归一化关键点做正面姿态判定（纯几何启发式，阈值后续按真实采集数据校准）。
 * 关键点会先换算到原图像素坐标再计算角度/比例，避免图片宽高比影响 roll。
 */
export function evaluateCatPose(
  normalizedLandmarks: { x: number; y: number }[],
  imageSize: ImageSize
): CatPoseResult {
  if (normalizedLandmarks.length < 9) {
    return unknownResult('猫脸关键点不完整，请重新拍摄');
  }

  const toPixel = (point: { x: number; y: number }) => ({
    x: point.x * imageSize.width,
    y: point.y * imageSize.height,
  });

  const landmarks = normalizedLandmarks.map(toPixel);
  const leftEye = landmarks[LEFT_EYE];
  const rightEye = landmarks[RIGHT_EYE];
  const nose = landmarks[NOSE];
  const leftEarTip = landmarks[LEFT_EAR_TIP];
  const rightEarTip = landmarks[RIGHT_EAR_TIP];

  const eyeDx = rightEye.x - leftEye.x;
  const eyeDy = rightEye.y - leftEye.y;
  const eyeDist = Math.hypot(eyeDx, eyeDy);
  const minSide = Math.min(imageSize.width, imageSize.height);

  if (!Number.isFinite(eyeDist) || eyeDist < minSide * 0.03) {
    return unknownResult('没有检测到清晰的猫脸，请让猫咪正对镜头并靠近引导框');
  }

  const mid = { x: (leftEye.x + rightEye.x) / 2, y: (leftEye.y + rightEye.y) / 2 };
  const rollDeg = (Math.atan2(eyeDy, eyeDx) * 180) / Math.PI;
  const yawOffset = (nose.x - mid.x) / eyeDist;
  const pitchRatio = (nose.y - mid.y) / eyeDist;
  const earsAboveEyes = leftEarTip.y < mid.y && rightEarTip.y < mid.y;

  const base = {
    landmarks: normalizedLandmarks,
    rollDeg: Math.round(rollDeg * 10) / 10,
    yawOffset: Math.round(yawOffset * 100) / 100,
    pitchRatio: Math.round(pitchRatio * 100) / 100,
  };

  let label: CatPoseLabel;
  let reason = '';

  if (Math.abs(yawOffset) > 0.3) {
    label = yawOffset > 0 ? 'right' : 'left';
    reason = label === 'right' ? '猫脸朝向偏右，请让猫咪正对镜头' : '猫脸朝向偏左，请让猫咪正对镜头';
  } else if (pitchRatio < 0.2) {
    label = 'up';
    reason = '猫咪在抬头，请让猫咪平视镜头';
  } else if (pitchRatio > 1.2) {
    label = 'down';
    reason = '猫咪在低头，请让猫咪平视镜头';
  } else if (Math.abs(rollDeg) > 20) {
    label = 'unknown';
    reason = '猫脸歪斜角度过大，请调整手机角度重拍';
  } else if (!earsAboveEyes) {
    label = 'unknown';
    reason = '猫脸不完整或角度异常，请让整张脸对准引导框';
  } else {
    label = 'front';
  }

  return {
    ...base,
    ok: label === 'front',
    label,
    reasons: label === 'front' ? [] : [reason],
  };
}

/** 拍照后调用：识别猫脸关键点并判断是否正面。任何失败都转成可展示的不可用原因。 */
export async function checkCatFacePose(uri: string, imageSize: ImageSize): Promise<CatPoseResult> {
  try {
    const session = await getSession();
    const tensor = await imageToTensor(uri);
    const outputs = await session.run({ input: tensor });
    const output = outputs.output;
    const data = output?.data as Float32Array | undefined;

    if (!data || data.length < 18) {
      throw new Error('模型输出格式异常');
    }

    const landmarks: { x: number; y: number }[] = [];
    for (let i = 0; i < 9; i += 1) {
      landmarks.push({ x: data[i * 2], y: data[i * 2 + 1] });
    }

    return evaluateCatPose(landmarks, imageSize);
  } catch (error) {
    console.warn('Cat pose check failed:', error);
    const message = error instanceof Error ? error.message : String(error);
    return unknownResult(`猫脸姿态识别失败：${message}`);
  }
}
