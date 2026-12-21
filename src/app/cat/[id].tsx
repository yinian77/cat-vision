import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions, type CameraCapturedPicture } from "expo-camera";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { checkCatFacePose } from "@/ai/pose-estimator";
import { checkPhotoQuality, type QualityResult } from "@/ai/quality-checker";
import { deletePhotoFile, savePhotoToDirectory } from "@/camera/photo-service";
import CatFaceGuide from "@/components/cat-face-guide";
import { addPhoto, deletePhoto, listPhotos } from "@/database/db";
import type { CatPhoto } from "@/types/cat";

export default function CatDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const catId = Array.isArray(id) ? id[0] : id;

  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraReady, setCameraReady] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [photos, setPhotos] = useState<CatPhoto[]>([]);
  const [previewPhoto, setPreviewPhoto] = useState<CatPhoto | null>(null);

  const refreshPhotos = useCallback(() => {
    if (!catId) return;
    listPhotos(catId).then(setPhotos);
  }, [catId]);

  useFocusEffect(refreshPhotos);

  const takePhoto = async () => {
    if (!catId || !cameraRef.current || !cameraReady || processing) return;
    setProcessing(true);
    let tempUri: string | null = null;

    try {
      const picture: CameraCapturedPicture | undefined = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        base64: false,
        skipProcessing: false,
      });

      if (!picture?.uri) {
        Alert.alert("拍照失败", "没有获取到照片，请重试。");
        return;
      }
      tempUri = picture.uri;

      // 1) 基础质量校验（清晰度 / 亮度 / 分辨率）。
      const quality: QualityResult = await checkPhotoQuality(picture.uri, {
        width: picture.width,
        height: picture.height,
      });

      if (!quality.ok) {
        Alert.alert("这张照片不可用", quality.reasons.join("\n"), [{ text: "重新拍摄" }]);
        return;
      }

      // 2) 猫脸关键点 + 正面姿态校验（本地 ONNX 模型）。
      const pose = await checkCatFacePose(picture.uri, {
        width: picture.width,
        height: picture.height,
      });

      if (!pose.ok) {
        Alert.alert("这张照片不可用", pose.reasons.join("\n"), [{ text: "重新拍摄" }]);
        return;
      }

      // 3) 校验通过，复制到永久目录并写入数据库。
      const permanentUri = await savePhotoToDirectory(catId, picture.uri);
      const photo: CatPhoto = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        catId,
        imagePath: permanentUri,
        sharpness: quality.sharpness,
        brightness: quality.brightness,
        qualityOk: true,
        createdAt: Date.now(),
      };
      await addPhoto(photo);
      Alert.alert("录入成功", `正面姿态通过，清晰度 ${quality.sharpness}，亮度 ${quality.brightness}`);
      refreshPhotos();
    } catch (error) {
      console.error("Capture failed:", error);
      Alert.alert("采集失败", "请检查摄像头权限和存储空间。");
    } finally {
      if (tempUri) {
        // 临时文件在复制后已不再需要，删除以免占用缓存。
        deletePhotoFile(tempUri);
      }
      setProcessing(false);
    }
  };

  const handleDeletePhoto = (photo: CatPhoto) => {
    Alert.alert("删除这张照片？", "删除后无法恢复。", [
      { text: "取消", style: "cancel" },
      {
        text: "删除",
        style: "destructive",
        onPress: async () => {
          await deletePhoto(photo.id);
          deletePhotoFile(photo.imagePath);
          setPreviewPhoto(null);
          refreshPhotos();
        },
      },
    ]);
  };

  if (!permission) {
    return <View style={styles.center} />;
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.permissionTitle}>需要摄像头权限</Text>
        <Text style={styles.permissionText}>用于实时预览和拍摄猫脸照片</Text>
        <Pressable style={styles.permissionButton} onPress={requestPermission}>
          <Text style={styles.permissionButtonText}>授权摄像头</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.cameraContainer}>
          <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" mode="picture" onCameraReady={() => setCameraReady(true)} />

          {/* 猫脸引导框 */}
          <View style={styles.overlay} pointerEvents="none">
            <CatFaceGuide width={358} strokeWidth={1.5} />
            <Text style={styles.guideText}>请将猫咪脸部对准引导框</Text>
          </View>

          <View style={styles.status}>
            <View style={[styles.statusDot, cameraReady && styles.statusDotReady]} />
            <Text style={styles.statusText}>{cameraReady ? "相机就绪" : "相机启动中…"}</Text>
          </View>
        </View>

        <Pressable style={[styles.captureButton, processing && styles.captureDisabled]} onPress={takePhoto} disabled={!cameraReady || processing}>
          {processing ? <ActivityIndicator color="#fff" /> : <Text style={styles.captureText}>拍摄并校验</Text>}
        </Pressable>

        <Text style={styles.hint}>拍摄后会自动检查清晰度、亮度和分辨率，并识别猫脸是否正面，不通过则不会保存。</Text>
        <Text style={styles.disclaimer}>采集阶段：使用本地猫脸关键点模型判断正面姿态，照片只保存在本机。</Text>

        <View style={styles.galleryHeader}>
          <Text style={styles.galleryTitle}>已录入照片（{photos.length}）</Text>
        </View>

        {photos.length === 0 ? (
          <View style={styles.galleryEmpty}>
            <Text style={styles.galleryEmptyText}>还没有照片，先拍一张吧</Text>
          </View>
        ) : (
          <FlatList
            data={photos}
            numColumns={3}
            scrollEnabled={false}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <View style={styles.thumbWrapper}>
                <Pressable
                  style={styles.thumbPress}
                  onPress={() => setPreviewPhoto(item)}
                >
                  <Image source={{ uri: item.imagePath }} style={styles.thumb} />
                </Pressable>
                <Pressable
                  style={styles.thumbDelete}
                  hitSlop={8}
                  onPress={() => handleDeletePhoto(item)}
                >
                  <Ionicons name="trash" size={14} color="#fff" />
                </Pressable>
              </View>
            )}
          />
        )}
      </ScrollView>

      {/* 查看大图 */}
      <Modal
        visible={previewPhoto !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewPhoto(null)}
      >
        <Pressable style={styles.previewBackdrop} onPress={() => setPreviewPhoto(null)}>
          {previewPhoto && (
            <Image
              source={{ uri: previewPhoto.imagePath }}
              style={styles.previewImage}
              resizeMode="contain"
            />
          )}
        </Pressable>
        <Pressable style={styles.previewClose} onPress={() => setPreviewPhoto(null)}>
          <Ionicons name="close" size={22} color="#fff" />
        </Pressable>
        {previewPhoto && (
          <Pressable
            style={styles.previewDelete}
            onPress={() => handleDeletePhoto(previewPhoto)}
          >
            <Ionicons name="trash" size={22} color="#fff" />
          </Pressable>
        )}
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f6f8",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f5f6f8",
    padding: 24,
  },
  permissionTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#16231a",
  },
  permissionText: {
    fontSize: 13,
    color: "#6b7a70",
    marginTop: 8,
    textAlign: "center",
  },
  permissionButton: {
    marginTop: 24,
    backgroundColor: "#258c4b",
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  permissionButtonText: {
    color: "#fff",
    fontWeight: "600",
  },
  scroll: {
    padding: 16,
    paddingBottom: 40,
  },
  cameraContainer: {
    width: "100%",
    aspectRatio: 3 / 4,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "#101510",
  },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  guideText: {
    position: "absolute",
    bottom: 24,
    color: "#fff",
    fontSize: 13,
    backgroundColor: "rgba(0,0,0,0.5)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  status: {
    position: "absolute",
    top: 14,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#f5c451",
  },
  statusDotReady: {
    backgroundColor: "#7CF29B",
  },
  statusText: {
    color: "#fff",
    fontSize: 12,
  },
  captureButton: {
    marginTop: 16,
    backgroundColor: "#258c4b",
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
  },
  captureDisabled: {
    opacity: 0.6,
  },
  captureText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  hint: {
    fontSize: 12,
    color: "#6b7a70",
    marginTop: 12,
    textAlign: "center",
  },
  disclaimer: {
    fontSize: 11,
    color: "#a0aca3",
    marginTop: 6,
    textAlign: "center",
  },
  galleryHeader: {
    marginTop: 28,
    marginBottom: 12,
  },
  galleryTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#16231a",
  },
  galleryEmpty: {
    paddingVertical: 32,
    alignItems: "center",
  },
  galleryEmptyText: {
    fontSize: 13,
    color: "#9aa79e",
  },
  thumbWrapper: {
    flex: 1 / 3,
    aspectRatio: 1,
    margin: 3,
    borderRadius: 10,
    overflow: "hidden",
    position: "relative",
  },
  thumbPress: {
    width: "100%",
    height: "100%",
  },
  thumb: {
    width: "100%",
    height: "100%",
  },
  thumbDelete: {
    position: "absolute",
    right: 5,
    top: 5,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.92)",
    alignItems: "center",
    justifyContent: "center",
  },
  previewImage: {
    width: "100%",
    height: "75%",
  },
  previewClose: {
    position: "absolute",
    top: 50,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  previewDelete: {
    position: "absolute",
    bottom: 50,
    alignSelf: "center",
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#c0392b",
    alignItems: "center",
    justifyContent: "center",
  },
});
