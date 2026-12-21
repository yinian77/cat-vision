# CatVision — AI 猫脸采集与识别 App

> iOS + Android ｜ Expo + React Native ｜ 自动 / 手动拍照

本文档定义 CatVision 的 AI 目标、技术路线与分阶段落地计划。

## 项目目标

本项目有两个不同但相互关联的 AI 目标：

1. **猫脸采集与质量判断**：判断猫脸是否存在、是否正面、是否清晰、是否完整，决定能不能拍照。
2. **猫咪身份识别**：利用采集的猫脸图片提取特征，判断两张照片是不是同一只猫。

这两个任务不能简单地用同一个检测模型完成，应采用三个模型：

- 猫脸检测模型：负责找到猫脸。
- 猫脸姿态模型：负责判断是否正面。
- 猫咪特征提取模型：负责区分不同猫咪。

第一版全部采用本地 AI 推理，不依赖网络。这样打开摄像头后就能实时检测，拍照也不会受到服务器响应速度影响。

## 目录

- [一、整体技术架构](#一整体技术架构)
- [二、技术选型](#二技术选型)
- [三、猫脸 AI 模型方案](#三猫脸-ai-模型方案)
- [四、项目目录设计](#四项目目录设计)
- [五、第一版可运行代码](#五第一版可运行代码)
- [六、第二阶段：接入真正的实时猫脸 AI](#六第二阶段接入真正的实时猫脸-ai)
- [七、自动拍照核心逻辑](#七自动拍照核心逻辑)
- [八、猫咪身份识别设计](#八猫咪身份识别设计)
- [九、第一版开发顺序](#九第一版开发顺序)
- [十、值得提前考虑的三个问题](#十值得提前考虑的三个问题)
- [十一、落地建议](#十一落地建议)

## 一、整体技术架构

| 模块 | 职责 |
| --- | --- |
| **CatVision App** | Expo + React Native + TypeScript |
| **Camera Engine** | 摄像头预览、帧处理 |
| **Detection Engine** | 猫脸检测、姿态判断 |
| **AI Inference Layer** | YOLO 猫脸检测；猫脸关键点 / 姿态估计；猫脸特征 Embedding；图片质量评分 |
| **Capture Manager** | 自动拍照、手动拍照 |
| **Identity Manager** | 猫咪身份匹配 |
| **Local Data Storage** | 照片、猫咪档案、特征向量、采集记录 |

## 二、技术选型

| 模块 | 技术 | 作用 |
| --- | --- | --- |
| App | Expo + RN | 跨平台 |
| 语言 | TypeScript | 业务代码 |
| 摄像头 | VisionCamera | 相机预览 |
| 帧分析 | VisionCamera Frame Output | 实时分析 |
| AI 检测 | YOLO | 猫脸检测 |
| AI 推理 | ONNX Runtime Mobile | 模型运行 |
| 画面覆盖 | React Native Skia | 猫脸框 |
| 动画 | Reanimated | 状态动画 |
| 图片 | Expo FileSystem | 本地图片 |
| 数据库 | expo-sqlite | 元数据 |
| 状态管理 | Zustand | App 状态 |

这里有一个技术上的取舍：

**建议第一版使用 Expo Development Build，而不是 Expo Go。**

因为摄像头实时帧分析、原生推理引擎都需要原生模块支持。

另外，ONNX Runtime Mobile 可以运行导出的 ONNX 模型，但它不是直接安装就能识别猫脸的模型。我们还需要自己准备经过猫脸数据训练的模型。

## 三、猫脸 AI 模型方案

这是整个项目最值得认真设计的部分。

### 3.1 猫脸检测模型

第一阶段建议使用 YOLO 小模型，训练一个 `cat_face` 类别。

模型输出示例：

```json
{
  "class": "cat_face",
  "confidence": 0.96,
  "box": [120, 80, 420, 390]
}
```

这里的坐标是检测框，不是猫脸关键点。

训练数据可以从以下方向收集：

- 正面猫脸。
- 左右侧脸。
- 仰头和低头。
- 不完整猫脸。
- 不同品种、毛色、光线环境。

训练完成后导出 ONNX：

```python
from ultralytics import YOLO

model = YOLO("best.pt")
model.export(
    format="onnx",
    imgsz=320,
    opset=17,
    simplify=True,
)
```

> 注意：`best.pt` 必须是已经训练好的猫脸检测模型，不能直接把通用 YOLO 模型当成猫脸模型。导出参数和移动端算子兼容性还需要实际测试。

### 3.2 猫脸正面姿态模型

这是第二个模型。建议第一版训练一个猫脸关键点模型，至少识别：

- 左眼中心
- 右眼中心
- 鼻子中心
- 左耳关键点
- 右耳关键点

通过关键点之间的位置关系，判断猫咪是否正对摄像头，例如：

- 左右眼是否都能看到。
- 鼻子是否位于两眼中心附近。
- 左右眼与鼻子的相对位置是否符合正面姿态。
- 两侧脸部是否明显不对称。

> 注意：猫咪的耳朵、眼睛会因为品种、毛发、姿态而变化，因此不能只使用一个固定的几何公式。最好用关键点数据训练姿态分类器，分类为 `front / left / right / up / down / unknown`。

### 3.3 猫咪身份识别模型

这个模型和猫脸检测完全不同。它需要输出一个特征向量（Embedding）：

```ts
type CatEmbedding = number[];

const embedding = [
  0.128,
  -0.245,
  0.873,
  0.312,
  // ...
];
```

两张图片分别提取特征，再计算余弦相似度：

$$
\operatorname{Similarity}(A, B) = \frac{A \cdot B}{\|A\|\|B\|}
$$

相似度越高，表示模型认为两张图片越接近。

> 这里要特别注意：**不能拿 YOLO 的检测置信度当作猫咪身份相似度。**

身份识别模型需要使用标注了猫咪身份的数据进行训练，例如：

```text
cat_001/
  front_01.jpg
  front_02.jpg
  left_01.jpg

cat_002/
  front_01.jpg
  front_02.jpg
  left_01.jpg
```

第一版可以先实现特征提取和相似度匹配接口，实际身份识别准确率需要后续通过真实猫咪数据集验证。

## 四、项目目录设计

建议从一开始就把 AI、摄像头、图片存储分离。

```text
cat-vision/
│
├── app/
│   ├── _layout.tsx
│   ├── index.tsx
│   ├── capture.tsx
│   ├── gallery.tsx
│   ├── cats.tsx
│   └── settings.tsx
│
├── src/
│   ├── components/
│   │   ├── CameraPreview.tsx
│   │   ├── CatGuideOverlay.tsx
│   │   ├── DetectionStatus.tsx
│   │   └── CaptureButton.tsx
│   │
│   ├── ai/
│   │   ├── detector.ts
│   │   ├── pose-estimator.ts
│   │   ├── embedding.ts
│   │   ├── quality-checker.ts
│   │   └── model-manager.ts
│   │
│   ├── camera/
│   │   ├── camera-service.ts
│   │   └── capture-manager.ts
│   │
│   ├── database/
│   │   ├── db.ts
│   │   ├── photo-repository.ts
│   │   └── cat-repository.ts
│   │
│   ├── services/
│   │   ├── identity-service.ts
│   │   └── dataset-service.ts
│   │
│   ├── stores/
│   │   ├── camera-store.ts
│   │   └── settings-store.ts
│   │
│   └── types/
│       ├── cat.ts
│       ├── detection.ts
│       └── photo.ts
│
├── assets/
│   └── models/
│       ├── cat-face-detector.onnx
│       ├── cat-face-landmarks.onnx
│       └── cat-embedding.onnx
│
├── app.json
└── package.json
```

这样未来更换模型时，不需要修改摄像头页面。

## 五、第一版可运行代码

先分成两个交付层次：

- 第一层：摄像头、猫脸框、拍照、图片保存、采集记录全部跑通。
- 第二层：接入真实猫脸模型，实现自动判断和自动拍照。

这里不使用人脸识别模型来假装检测猫脸，也不使用随机数据模拟 AI 识别。第一层先把完整 App 骨架跑起来。

### 5.1 创建项目

```bash
npx create-expo-app@latest cat-vision
cd cat-vision
```

安装依赖：

```bash
npx expo install expo-camera
npx expo install expo-file-system
npx expo install expo-sqlite
npx expo install expo-image
npx expo install expo-router
```

第一版用 Expo 官方 Camera 完成相机功能。它支持 iOS、Android，也可以在 Expo Go 中先测试。后续接入实时 AI 帧处理时，再迁移到 VisionCamera。

### 5.2 配置 app.json

```json
{
  "expo": {
    "name": "CatVision",
    "slug": "cat-vision",
    "scheme": "catvision",
    "plugins": [
      [
        "expo-camera",
        {
          "cameraPermission": "允许 CatVision 使用摄像头采集猫脸照片",
          "microphonePermission": false
        }
      ]
    ],
    "ios": {
      "supportsTablet": false
    },
    "android": {
      "permissions": [
        "android.permission.CAMERA"
      ]
    }
  }
}
```

### 5.3 定义 AI 检测接口

`src/ai/detector.ts`

这是整个项目的核心抽象。以后无论换 YOLO、ONNX，还是原生模型，都不影响 UI。

```ts
export interface CatDetection {
  detected: boolean;
  confidence: number;

  box?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };

  pose: {
    yaw: number;
    pitch: number;
    roll: number;
    label: "front" | "left" | "right" | "up" | "down" | "unknown";
  };

  quality: {
    sharpness: number;
    complete: boolean;
  };
}

export interface CatDetector {
  initialize(): Promise<void>;

  detect(imageUri: string): Promise<CatDetection>;

  dispose(): Promise<void>;
}
```

### 5.4 定义采集规则

`src/ai/quality-checker.ts`

```ts
import type { CatDetection } from "./detector";

export const captureRules = {
  minConfidence: 0.85,

  maxYaw: 15,
  maxPitch: 15,
  maxRoll: 15,

  minSharpness: 0.7,

  stableFrames: 10,

  cooldownMs: 2000,
};

export function isCaptureAllowed(
  result: CatDetection
): boolean {
  if (!result.detected) return false;

  if (result.confidence < captureRules.minConfidence) {
    return false;
  }

  if (result.pose.label !== "front") {
    return false;
  }

  if (Math.abs(result.pose.yaw) > captureRules.maxYaw) {
    return false;
  }

  if (Math.abs(result.pose.pitch) > captureRules.maxPitch) {
    return false;
  }

  if (Math.abs(result.pose.roll) > captureRules.maxRoll) {
    return false;
  }

  if (result.quality.sharpness < captureRules.minSharpness) {
    return false;
  }

  if (!result.quality.complete) {
    return false;
  }

  return true;
}
```

> 注意：这些阈值只是初始工程配置，实际需要根据模型输出定义、摄像头坐标和采集数据进行校准。

### 5.5 实现摄像头采集页面

`app/index.tsx`

这个页面包含：

- 摄像头实时预览。
- 猫脸引导框。
- 自动 / 手动采集切换。
- 拍照按钮。
- 图片数量。
- 拍照后本地保存。

```tsx
import React, { useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  SafeAreaView,
  Alert,
} from "react-native";

import {
  CameraView,
  useCameraPermissions,
} from "expo-camera";

import * as FileSystem from "expo-file-system/legacy";

type CaptureMode = "auto" | "manual";

export default function CaptureScreen() {
  const cameraRef = useRef<CameraView>(null);

  const [permission, requestPermission] =
    useCameraPermissions();

  const [mode, setMode] = useState<CaptureMode>("manual");
  const [count, setCount] = useState(0);
  const [isCapturing, setIsCapturing] = useState(false);

  // 当前第一版还没有接入真实 AI 模型
  const [modelReady] = useState(false);

  const takePhoto = async () => {
    if (!cameraRef.current || isCapturing) return;

    if (!modelReady && mode === "auto") {
      Alert.alert(
        "AI 模型尚未接入",
        "自动拍照需要先接入猫脸检测和姿态识别模型。"
      );
      return;
    }

    try {
      setIsCapturing(true);

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        skipProcessing: false,
      });

      if (!photo?.uri) return;

      const directory =
        `${FileSystem.documentDirectory}cat-dataset/`;

      const info = await FileSystem.getInfoAsync(directory);

      if (!info.exists) {
        await FileSystem.makeDirectoryAsync(directory, {
          intermediates: true,
        });
      }

      const filename = `cat_${Date.now()}.jpg`;
      const destination = directory + filename;

      await FileSystem.copyAsync({
        from: photo.uri,
        to: destination,
      });

      setCount((value) => value + 1);

      Alert.alert("采集成功", `照片已保存：${filename}`);
    } catch (error) {
      console.error("Capture failed:", error);
      Alert.alert("拍照失败", "请检查摄像头权限和存储空间。");
    } finally {
      setIsCapturing(false);
    }
  };

  if (!permission) {
    return <View style={styles.center} />;
  }

  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>需要摄像头权限</Text>

        <Pressable
          style={styles.primaryButton}
          onPress={requestPermission}
        >
          <Text style={styles.buttonText}>授权摄像头</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>CatVision</Text>
          <Text style={styles.subtitle}>
            AI 猫脸采集工具
          </Text>
        </View>

        <View style={styles.counter}>
          <Text style={styles.counterText}>
            已采集 {count} 张
          </Text>
        </View>
      </View>

      <View style={styles.cameraContainer}>
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing="back"
          mode="picture"
        />

        {/* 猫脸引导框 */}
        <View style={styles.overlay}>
          <View style={styles.guide}>
            <View style={styles.cornerTL} />
            <View style={styles.cornerTR} />
            <View style={styles.cornerBL} />
            <View style={styles.cornerBR} />
          </View>

          <Text style={styles.guideText}>
            请让猫咪正面看向摄像头
          </Text>
        </View>

        {/* 检测状态 */}
        <View style={styles.status}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText}>
            {modelReady ? "AI 检测中" : "等待接入猫脸检测模型"}
          </Text>
        </View>
      </View>

      <View style={styles.controls}>
        <Text style={styles.modeTitle}>拍照模式</Text>

        <View style={styles.modeContainer}>
          <Pressable
            style={[
              styles.modeButton,
              mode === "manual" && styles.activeMode,
            ]}
            onPress={() => setMode("manual")}
          >
            <Text style={styles.buttonText}>手动拍照</Text>
          </Pressable>

          <Pressable
            style={[
              styles.modeButton,
              mode === "auto" && styles.activeMode,
            ]}
            onPress={() => setMode("auto")}
          >
            <Text style={styles.buttonText}>自动拍照</Text>
          </Pressable>
        </View>

        <Pressable
          style={[
            styles.captureButton,
            isCapturing && { opacity: 0.5 },
          ]}
          onPress={takePhoto}
          disabled={isCapturing || mode === "auto"}
        >
          <View style={styles.captureInner} />
        </Pressable>

        <Text style={styles.hint}>
          {mode === "manual"
            ? "点击按钮拍摄猫咪正面照片"
            : "自动拍照将在 AI 模型接入后启用"}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#101510",
  },
  center: {
    flex: 1,
    backgroundColor: "#101510",
    justifyContent: "center",
    alignItems: "center",
    gap: 20,
  },
  header: {
    height: 75,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 23,
    fontWeight: "700",
    color: "#fff",
  },
  subtitle: {
    color: "#a4b2a5",
    marginTop: 3,
  },
  counter: {
    backgroundColor: "#26352a",
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 20,
  },
  counterText: {
    color: "#8bea9c",
    fontSize: 12,
  },
  cameraContainer: {
    flex: 1,
    overflow: "hidden",
    marginHorizontal: 12,
    borderRadius: 22,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
  },
  guide: {
    width: 270,
    height: 310,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.4)",
    borderRadius: 140,
  },
  cornerTL: {
    position: "absolute",
    left: 0,
    top: 0,
    width: 35,
    height: 35,
    borderLeftWidth: 4,
    borderTopWidth: 4,
    borderColor: "#7CF29B",
    borderTopLeftRadius: 20,
  },
  cornerTR: {
    position: "absolute",
    right: 0,
    top: 0,
    width: 35,
    height: 35,
    borderRightWidth: 4,
    borderTopWidth: 4,
    borderColor: "#7CF29B",
    borderTopRightRadius: 20,
  },
  cornerBL: {
    position: "absolute",
    left: 0,
    bottom: 0,
    width: 35,
    height: 35,
    borderLeftWidth: 4,
    borderBottomWidth: 4,
    borderColor: "#7CF29B",
    borderBottomLeftRadius: 20,
  },
  cornerBR: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 35,
    height: 35,
    borderRightWidth: 4,
    borderBottomWidth: 4,
    borderColor: "#7CF29B",
    borderBottomRightRadius: 20,
  },
  guideText: {
    position: "absolute",
    bottom: 45,
    color: "#fff",
    fontSize: 14,
    backgroundColor: "rgba(0,0,0,0.5)",
    padding: 10,
    borderRadius: 20,
  },
  status: {
    position: "absolute",
    top: 20,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 30,
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#f5c451",
  },
  statusText: {
    color: "#fff",
    fontSize: 12,
  },
  controls: {
    height: 205,
    alignItems: "center",
    paddingTop: 15,
  },
  modeTitle: {
    color: "#b6c5b8",
    fontSize: 13,
  },
  modeContainer: {
    flexDirection: "row",
    gap: 12,
    marginTop: 12,
  },
  modeButton: {
    backgroundColor: "#29342c",
    paddingHorizontal: 25,
    paddingVertical: 11,
    borderRadius: 25,
  },
  activeMode: {
    backgroundColor: "#258c4b",
  },
  primaryButton: {
    backgroundColor: "#258c4b",
    padding: 15,
    borderRadius: 12,
  },
  buttonText: {
    color: "#fff",
    fontWeight: "600",
  },
  captureButton: {
    width: 68,
    height: 68,
    borderRadius: 40,
    borderWidth: 4,
    borderColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 18,
  },
  captureInner: {
    width: 52,
    height: 52,
    borderRadius: 30,
    backgroundColor: "#fff",
  },
  hint: {
    marginTop: 8,
    fontSize: 11,
    color: "#8d9c8f",
  },
});
```

### 5.6 启动项目

```bash
npx expo start
```

用 Expo Go 扫码，可以先验证：

- 摄像头能否打开。
- 猫脸引导框能否显示。
- 手动拍照是否正常。
- 照片是否保存到应用本地目录。

这里有意将自动拍照按钮保持为未启用状态，因为还没有真实检测模型，不能让用户误以为已经实现了 AI 判断。

## 六、第二阶段：接入真正的实时猫脸 AI

上面第一版的相机已经能运行。接下来才是把它升级成真正的 AI 采集器，建议正式迁移到 VisionCamera。

### 6.1 为什么最终选择 VisionCamera？

| 方案 | 阶段 | 能力 |
| --- | --- | --- |
| **Expo Camera** | 第一版 | 摄像头预览、手动拍照、图片保存、快速验证 UI |
| **VisionCamera** | 正式版 | 实时视频帧输出、原生 AI 模型推理、连续姿态检测、自动拍照、更灵活的摄像头控制 |

VisionCamera 当前 V5 使用 `useFrameOutput` 获取实时帧，并且支持使用 Swift / Kotlin 编写原生帧处理插件。

正式迁移时安装：

```bash
npm install react-native-vision-camera
npx expo install expo-dev-client

npx expo prebuild
```

然后构建开发版本：

```bash
npx expo run:android
```

iOS 则需要 macOS 和 Xcode：

```bash
npx expo run:ios
```

> 注意：VisionCamera 的 V5 API 和旧版 V4 不完全一样，后续开发必须按照同一版本的文档编写，不能混用旧版 `useFrameProcessor` 和新版 `useFrameOutput`。

### 6.2 实时检测的处理流程

```text
Camera Frame
     |
     v
图像缩放 / 预处理
     |
     v
Cat Face Detector
     |
     v
获取猫脸 Bounding Box
     |
     v
Cat Landmark Model
     |
     v
计算正面姿态
     |
     v
Quality Checker
     |
     v
Capture Manager
     |
     +------ 手动拍照
     |
     +------ 自动拍照
```

建议检测频率先控制在每秒 5～10 次，不需要每秒 30 帧都跑 AI。

而且要避免每一帧都创建新的推理任务。模型繁忙时跳过当前帧即可，防止任务堆积。

### 6.3 ONNX 模型接入

React Native 可以使用：

```bash
npm install onnxruntime-react-native
```

它支持 iOS 和 Android 的 ONNX 模型推理，也有 Expo Prebuild 配置方式，例如：

```json
{
  "expo": {
    "plugins": [
      "onnxruntime-react-native"
    ]
  }
}
```

模型初始化：

```ts
import * as ort from "onnxruntime-react-native";

export async function loadCatModel() {
  const session = await ort.InferenceSession.create(
    modelPath
  );

  return session;
}
```

这里的 `modelPath` 要指向已经复制到应用可访问目录的 ONNX 文件。模型文件管理、输入张量构造、图像 RGB 转换、输出解析、NMS 和坐标映射都还需要实现。

> **一个重要的性能建议：** 不要直接在 React 组件里每帧调用 ONNX 推理。正式版本应该把图像预处理和推理尽可能放到原生侧，使用 VisionCamera Frame Output + 原生插件完成。
>
> ONNX Runtime React Native 可以先用于静态图片模型验证；实时生产版本再根据 iOS、Android 的实际性能测试决定采用 ONNX Runtime 原生插件，还是分别使用 iOS Core ML 和 Android LiteRT。

## 七、自动拍照核心逻辑

这里是整个 App 的关键业务逻辑。`src/camera/capture-manager.ts`：

```ts
import type { CatDetection } from "../ai/detector";
import { isCaptureAllowed } from "../ai/quality-checker";

export class CaptureManager {
  private stableCount = 0;
  private lastCaptureAt = 0;

  constructor(
    private readonly onCapture: () => Promise<void>
  ) {}

  async process(result: CatDetection) {
    if (!isCaptureAllowed(result)) {
      this.stableCount = 0;
      return false;
    }

    this.stableCount += 1;

    if (this.stableCount < 10) {
      return false;
    }

    const now = Date.now();

    if (now - this.lastCaptureAt < 2000) {
      return false;
    }

    this.lastCaptureAt = now;
    this.stableCount = 0;

    await this.onCapture();

    return true;
  }

  reset() {
    this.stableCount = 0;
  }
}
```

这只是自动拍照的业务核心。实际接入后还要增加：

- 模型结果过期检查。
- 摄像头是否正在拍照。
- 自动拍照开关。
- 用户离开页面时取消检测。
- 连拍去重。
- 拍照失败后的重试。

另外，连续 10 次检测并不等于连续 10 个视频帧，应该按照实际检测时间间隔校准，避免不同手机运行速度不同造成结果不一致。

## 八、猫咪身份识别设计

建议采集照片时，就把身份识别的数据结构设计好。数据库可以先使用 SQLite。

### 8.1 三张核心表

**cats：猫咪档案**

```sql
CREATE TABLE IF NOT EXISTS cats (
  id TEXT PRIMARY KEY,
  name TEXT,
  created_at INTEGER NOT NULL
);
```

**photos：猫脸照片**

```sql
CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  cat_id TEXT,
  image_path TEXT NOT NULL,
  confidence REAL,
  yaw REAL,
  pitch REAL,
  roll REAL,
  sharpness REAL,
  is_front INTEGER,
  created_at INTEGER NOT NULL,
  FOREIGN KEY(cat_id) REFERENCES cats(id)
);
```

**embeddings：猫脸特征**

```sql
CREATE TABLE IF NOT EXISTS embeddings (
  id TEXT PRIMARY KEY,
  photo_id TEXT NOT NULL,
  model_version TEXT NOT NULL,
  vector_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY(photo_id) REFERENCES photos(id)
);
```

### 8.2 身份识别流程

1. 新猫脸照片 → Embedding 特征提取。
2. 与已有猫咪特征比较。
3. 高相似度 → 候选已有猫咪。
4. 低相似度 → 可能是新猫咪。

不要一开始就用固定的 0.8 或 0.9 作为身份判断阈值。

应该先采集一批有真实身份标签的猫咪照片，计算：

- 同一只猫不同照片的相似度分布。
- 不同猫之间的相似度分布。
- 不同光照、角度、距离下的识别效果。

然后确定阈值，并保留「无法确定」这个结果，避免把不同猫咪错误合并。

## 九、第一版开发顺序

不要同时开发三个模型，否则开发成本会比较高。按这个顺序推进：

1. **阶段 1：App 基础功能**（先做这个）
   - Expo 项目初始化
   - 摄像头预览
   - 猫脸轮廓框
   - 手动拍照
   - 本地图片保存
   - 图片列表
2. **阶段 2：猫脸检测**
   - 准备猫脸检测数据集
   - 训练 YOLO 猫脸检测模型
   - 导出 ONNX
   - 接入 VisionCamera
   - 实时绘制猫脸检测框
3. **阶段 3：正面姿态识别**
   - 训练猫脸关键点模型
   - 计算猫脸姿态
   - 加入清晰度判断
   - 实现自动拍照
   - 实现自动和手动切换
4. **阶段 4：猫咪身份识别**
   - 训练猫脸 Embedding 模型
   - 特征向量存储
   - 相似度匹配
   - 猫咪档案管理
   - 同一只猫的多照片关联
5. **阶段 5：数据集导出**
   - 批量导出照片
   - 导出 JSON 标注
   - 按猫咪身份分类
   - 支持后续 AI 模型训练

## 十、值得提前考虑的三个问题

1. **数据集质量比照片数量更重要。** 不要全部采集同一角度、同一光线的照片。虽然主要采集正面猫脸，但身份识别还需要适量不同光照、距离、轻微角度变化的样本。
2. **模型许可要提前确认。** 如果使用 Ultralytics YOLO 训练和部署商业闭源 App，需要核对 AGPL-3.0 与 Enterprise 许可要求，不要默认训练出来的模型就没有许可约束。
3. **尽量保留原始照片。** AI 检测时可以使用缩小后的图像，但正式采集要保存原始分辨率，避免影响未来模型训练。

## 十一、落地建议

建议先把 CatVision 做成一个真正可以运行的 Expo 项目，而不是停留在架构图阶段。

**第一版开发目标：**

| 模块 | 目标 |
| --- | --- |
| 摄像头 | 实时预览、拍照 |
| 猫脸引导 | 轮廓框、位置提示 |
| 照片管理 | 本地保存、浏览、删除 |
| AI 接口 | 为真实模型预留接口 |

**正式技术路线：**

- Expo + TypeScript
- VisionCamera
- ONNX Runtime
- SQLite
- 本地 AI 推理

> **特别注意：** 第一版先完成相机和图片管理，第二版再接真实模型。不要把模拟检测当作已经完成的猫脸 AI。

### 待确认事项

有一个会直接影响模型训练方案的问题：**App 需要识别哪一种猫咪身份？**

- A：每只猫都不一样，需要通过脸部判断具体是哪一只猫（类似宠物身份识别）。
- B：只需要判断是否为猫，以及猫脸是否符合正面采集要求。
- C：两者都需要，既要判断正面，也要区分不同猫咪。

建议选 C：这样从第一天采集数据开始，就可以为后面的猫咪身份识别做好准备。
