import * as ImageManipulator from 'expo-image-manipulator';
import { decode } from 'jpeg-js';

export interface QualityRules {
  thumbSize: number;
  minSharpness: number;
  minBrightness: number;
  maxBrightness: number;
  minWidth: number;
  minHeight: number;
}

export const defaultRules: QualityRules = {
  thumbSize: 160,
  minSharpness: 60,
  minBrightness: 40,
  maxBrightness: 215,
  minWidth: 480,
  minHeight: 480,
};

export interface QualityResult {
  ok: boolean;
  reasons: string[];
  sharpness: number;
  brightness: number;
  width: number;
  height: number;
}

/** 把 base64 字符串解码为 Uint8Array（React Native 环境提供全局 atob）。 */
function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** 灰度化（ITU-R 601 亮度公式）。 */
function toGray(data: Uint8Array, width: number, height: number): Float32Array {
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i += 1) {
    const offset = i * 4;
    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];
    gray[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }
  return gray;
}

/** 拉普拉斯方差，用于衡量图像清晰度（对焦是否实）。 */
function laplacianVariance(gray: Float32Array, width: number, height: number): number {
  if (width < 3 || height < 3) return 0;

  const values: number[] = [];
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const lap =
        4 * gray[i] -
        gray[i - 1] -
        gray[i + 1] -
        gray[i - width] -
        gray[i + width];
      values.push(lap);
    }
  }

  if (values.length === 0) return 0;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance =
    values.reduce((sum, v) => sum + (v - mean) * (v - mean), 0) / values.length;
  return variance;
}

/**
 * 对一张本地图片做基础质量检测：分辨率、清晰度、亮度。
 * 不判断画面里是不是猫脸——那是后续 AI 阶段的工作。
 *
 * @param uri 图片路径
 * @param originalSize 原图尺寸，用于分辨率判断（缩略图尺寸不能用于此判断）
 */
export async function checkPhotoQuality(
  uri: string,
  originalSize: { width: number; height: number },
  rules: QualityRules = defaultRules
): Promise<QualityResult> {
  const reasons: string[] = [];

  // 1) 生成缩略图并解码，避免对全分辨率大图做逐像素计算导致卡顿。
  const manipulated = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: rules.thumbSize } }],
    { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true }
  );

  if (!manipulated.base64) {
    throw new Error('无法读取缩略图数据');
  }

  const raw = decode(base64ToBytes(manipulated.base64), { useTArray: true });
  const gray = toGray(raw.data, raw.width, raw.height);

  const sharpness = laplacianVariance(gray, raw.width, raw.height);
  let brightnessSum = 0;
  for (let i = 0; i < gray.length; i += 1) brightnessSum += gray[i];
  const brightness = gray.length > 0 ? brightnessSum / gray.length : 0;

  const { width, height } = originalSize;

  if (width < rules.minWidth || height < rules.minHeight) {
    reasons.push(`分辨率过低（${width}×${height}），请靠近一些再拍`);
  }
  if (sharpness < rules.minSharpness) {
    reasons.push('画面有点模糊，请稳住手机重新拍摄');
  }
  if (brightness < rules.minBrightness) {
    reasons.push('光线太暗，请到明亮一些的地方');
  } else if (brightness > rules.maxBrightness) {
    reasons.push('光线太亮/过曝，请避开强光直射');
  }

  return {
    ok: reasons.length === 0,
    reasons,
    sharpness: Math.round(sharpness * 100) / 100,
    brightness: Math.round(brightness * 100) / 100,
    width,
    height,
  };
}
