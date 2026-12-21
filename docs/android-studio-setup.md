# Android Studio 安装与工具版本说明

适用项目：CatVision（Expo SDK 58 / React Native 0.88.2，使用 npm）
适用系统：Windows 10 / 11 64 位（不支持 ARM 版 Windows）

## 一、什么时候需要安装

| 场景 | 是否需要 Android Studio |
| --- | --- |
| 用 Expo Go 在手机上预览（`npx expo start`） | 不需要 |
| 本地编译 Android 开发版（`npx expo run:android`） | 需要 |

本项目包含原生模块（`onnxruntime-react-native`、`react-native-reanimated` 等），做真机或模拟器原生调试时必须本地编译，因此需要下面这套环境。

## 二、版本清单

### 2.1 需要手动安装

| 工具 | 版本 | 说明 |
| --- | --- | --- |
| Android Studio | Rabbit 3（2026.2.3）或更新；最低 Panda 3（2025.3.3） | 项目 `compileSdk` 为 37，低于最低版本无法编译 |
| JDK | 17（推荐 Zulu 17 或 Microsoft OpenJDK 17） | AGP 9.2 要求 JDK ≥ 17；`JAVA_HOME` 指向该目录 |
| Node.js | 22.13 及以上（推荐 22 LTS，本项目验证版本 22.16.0） | npm 随 Node 一起安装 |

### 2.2 在 Android Studio 的 SDK Manager 中安装

| SDK 组件 | 版本 | 说明 |
| --- | --- | --- |
| Android SDK Platform | 37.0（Android 17） | 对应项目 `compileSdk = 37` |
| Sources for Android | 37.0 | 查看系统源码时使用 |
| Android SDK Build-Tools | 37.0.0 | AGP 9.2 最低要求 36.0.0 |
| NDK (Side by side) | 27.1.12297006 | React Native 0.88 默认版本 |
| CMake | 3.22.1 | 编译 Expo 模块的 C++ 代码 |
| Android SDK Platform-Tools | 最新 | 提供 `adb` |
| Android SDK Command-line Tools | latest | 提供 `sdkmanager` |
| Android Emulator | 最新 | 只用真机调试可不装 |
| 系统镜像 | Android 17（API 37） | 模拟器使用；真机调试可不装 |

### 2.3 由项目自动提供，无需手动安装

| 工具 | 版本 | 来源 |
| --- | --- | --- |
| Gradle | 9.4.1 | `gradlew` 首次构建时自动下载 |
| Android Gradle Plugin | 9.2.1 | React Native 0.88 的版本目录 |
| Kotlin | 2.2.0 | React Native 0.88 的版本目录 |

### 2.4 硬件要求

| 项目 | 最低 | 推荐 |
| --- | --- | --- |
| 内存 | 8 GB（用模拟器 16 GB） | 32 GB |
| 磁盘 | 16 GB 可用空间 | SSD，32 GB 以上 |
| CPU | 支持虚拟化（Intel VT-x / AMD-V，需在 BIOS 开启） | 2017 年后的 i5 / Ryzen 5 及以上 |

## 三、安装步骤

### 3.1 安装 Node.js

1. 从 <https://nodejs.org> 下载 22 LTS 的 Windows 安装包并安装（保持默认选项）。
2. 新开一个终端验证：

```bash
node -v
npm -v
```

### 3.2 安装 JDK 17

1. 下载并安装 Zulu 17 或 Microsoft OpenJDK 17（默认安装即可）。
2. 记下安装目录，例如 `C:\Program Files\Zulu\zulu-17`。
3. 新建环境变量 `JAVA_HOME`，值为该目录。
4. 验证：

```bash
java -version
```

输出应包含 `17.x`。

### 3.3 安装 Android Studio

1. 从 <https://developer.android.com/studio> 下载 Windows 安装包（`.exe`）并安装。
2. 首次启动会进入 Setup Wizard：`Install Type` 选择 **Standard**，一路 Next 并接受许可，等待 SDK 下载完成。
3. 打开 `Tools > SDK Manager`：
   - `SDK Platforms` 页签：勾选 `Show Package Details`，展开 `Android 17.0 ("CinnamonBun")`，勾选 **Android SDK Platform 37.0** 和 **Sources for Android 37.0**。
   - `SDK Tools` 页签：勾选 `Show Package Details`，安装 **Android SDK Build-Tools 37.0.0**、**NDK (Side by side) 27.1.12297006**、**CMake 3.22.1**、**Android SDK Platform-Tools**、**Android SDK Command-line Tools (latest)**、**Android Emulator**。
4. 在 `SDK Tools` 页面顶部记下 `Android SDK Location`，默认是：

```text
C:\Users\<你的用户名>\AppData\Local\Android\Sdk
```

### 3.4 配置环境变量

在「系统属性 > 环境变量」中新增或修改：

| 变量 | 值 |
| --- | --- |
| `ANDROID_HOME` | `C:\Users\<你的用户名>\AppData\Local\Android\Sdk` |
| `JAVA_HOME` | JDK 17 安装目录，例如 `C:\Program Files\Zulu\zulu-17` |
| `Path` | 追加 `%ANDROID_HOME%\platform-tools` 和 `%ANDROID_HOME%\emulator` |

改完后**重新打开终端**，验证：

```bash
adb --version
java -version
```

### 3.5 接受 SDK 许可

```bash
sdkmanager --licenses
```

一路输入 `y` 同意。若提示 `sdkmanager` 不是内部命令，说明 `cmdline-tools` 未安装或未加入 `Path`。

### 3.6 创建模拟器（可选，用真机可跳过）

`Tools > Device Manager > Create Device`，选择任意手机型号，系统镜像选 **Android 17（API 37）**，完成后启动一次确认能开机。

### 3.7 在项目里构建

在项目根目录执行：

```bash
npm install
npx expo run:android
```

首次执行会自动生成 `android/` 目录（Expo 的 Continuous Native Generation），**不要手动修改或提交这个目录**，原生配置请写在 `app.json` 里。

构建成功并安装到设备后，日常开发只需：

```bash
npx expo start
```

然后按 `a` 打开已安装的应用。

## 四、验收清单

| 检查项 | 命令 | 期望结果 |
| --- | --- | --- |
| Node 版本 | `node -v` | `v22.x`（≥ 22.13） |
| JDK 版本 | `java -version` | `17.x` |
| adb 可用 | `adb devices` | 列出已连接设备 |
| SDK 路径 | `echo %ANDROID_HOME%` | 指向 Android SDK 目录 |
| 依赖健康 | `npx expo-doctor` | 无报错 |
| 本地构建 | `npx expo run:android` | 编译成功并安装到设备 |

## 五、常见问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 构建报 JDK 版本错误 | Gradle 用了错误 JDK | Android Studio 中 `Settings > Build, Execution, Deployment > Build Tools > Gradle`，把 `Gradle JDK` 设为 17 |
| `CMake '3.22.1' was not found` | 未装对应 CMake | SDK Manager 的 SDK Tools 中安装 CMake 3.22.1 |
| `NDK not configured` | 未装 NDK | 安装 NDK 27.1.12297006 |
| `adb` 不是内部命令 | `platform-tools` 未加入 `Path` | 补上 `%ANDROID_HOME%\platform-tools` 后重开终端 |
| 模拟器无法启动 | BIOS 未开启虚拟化 | 开机进 BIOS 开启 VT-x / AMD-V，或在 Windows 中启用「虚拟机平台」 |
| 构建报路径相关错误 | 项目路径含空格或中文 | 本项目当前路径为 `D:\Project test\111\猫脸\cat-vision`，建议先移动到纯英文无空格路径（如 `D:\dev\cat-vision`）再构建 |
| 修改了原生配置但不生效 | 未重新编译 | 重新执行 `npx expo run:android`；必要时先 `npx expo prebuild --clean` |

## 参考

- Expo 环境配置：<https://docs.expo.dev/get-started/set-up-your-environment/>
- Android Studio 安装与系统要求：<https://developer.android.com/studio/install>
- AGP 9.2 兼容性（Gradle / JDK / Build Tools）：<https://developer.android.com/build/releases/agp-9-2-0-release-notes>
