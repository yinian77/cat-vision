import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { clearAllPhotoFiles } from "@/camera/photo-service";
import ConfirmClearModal from "@/components/confirm-clear-modal";
import { clearAllData, clearAllPhotos } from "@/database/db";

type ClearTarget = "cache" | "all" | null;

export default function SettingsScreen() {
  const [clearing, setClearing] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<ClearTarget>(null);
  const [confirmSeq, setConfirmSeq] = useState(0);

  const openConfirm = (target: Exclude<ClearTarget, null>) => {
    setConfirmSeq((n) => n + 1);
    setConfirmTarget(target);
  };

  const handleClearCache = () => openConfirm("cache");

  const handleClearAllData = () => openConfirm("all");

  const doClearCache = async () => {
    setConfirmTarget(null);
    setClearing(true);
    try {
      await clearAllPhotos();
      clearAllPhotoFiles();
      Alert.alert("清除完成", "所有猫脸照片已删除。");
    } catch (error) {
      console.error("Clear cache failed:", error);
      Alert.alert("清除失败", "请稍后重试。");
    } finally {
      setClearing(false);
    }
  };

  const doClearAllData = async () => {
    setConfirmTarget(null);
    setClearingAll(true);
    try {
      await clearAllData();
      clearAllPhotoFiles();
      Alert.alert("清除完成", "所有猫咪档案和照片已删除。");
    } catch (error) {
      console.error("Clear all data failed:", error);
      Alert.alert("清除失败", "请稍后重试。");
    } finally {
      setClearingAll(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="information-circle-outline" size={20} color="#258c4b" />
            <Text style={styles.cardTitle}>关于 CatVision</Text>
          </View>
          <Text style={styles.rowLabel}>版本</Text>
          <Text style={styles.rowValue}>1.0.0</Text>
          <Text style={styles.divider} />
          <Text style={styles.rowLabel}>当前阶段</Text>
          <Text style={styles.rowValue}>猫脸采集（基础质量校验）</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="folder-outline" size={20} color="#258c4b" />
            <Text style={styles.cardTitle}>照片存储</Text>
          </View>
          <Text style={styles.description}>
            采集的照片保存在 App 私有目录 cat-dataset/ 下，按猫咪分文件夹存放，不会出现在系统相册。
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="trash-outline" size={20} color="#c0392b" />
            <Text style={styles.cardTitle}>清除缓存</Text>
          </View>
          <Text style={styles.description}>
            删除所有已录入的猫脸照片，猫咪档案会保留。此操作不可恢复。
          </Text>
          <Pressable
            style={[styles.dangerButton, clearing && styles.dangerButtonDisabled]}
            onPress={handleClearCache}
            disabled={clearing}
          >
            {clearing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.dangerButtonText}>清除所有猫脸照片</Text>
            )}
          </Pressable>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="warning-outline" size={20} color="#c0392b" />
            <Text style={styles.cardTitle}>清除所有数据</Text>
          </View>
          <Text style={styles.description}>
            删除全部猫咪档案和猫脸照片，包括 SQLite 记录和图片文件。此操作不可恢复。
          </Text>
          <Pressable
            style={[styles.dangerButton, clearingAll && styles.dangerButtonDisabled]}
            onPress={handleClearAllData}
            disabled={clearingAll}
          >
            {clearingAll ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.dangerButtonText}>清除所有数据</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>

      <ConfirmClearModal
        key={`cache-${confirmSeq}`}
        visible={confirmTarget === "cache"}
        title="再次确认：清除缓存"
        message="这将删除所有猫脸照片，猫咪档案会保留，且不可恢复。请输入「清除」确认。"
        onCancel={() => setConfirmTarget(null)}
        onConfirm={doClearCache}
      />
      <ConfirmClearModal
        key={`all-${confirmSeq}`}
        visible={confirmTarget === "all"}
        title="再次确认：清除所有数据"
        message="这将删除所有猫咪档案和照片，且不可恢复。请输入「清除」确认。"
        onCancel={() => setConfirmTarget(null)}
        onConfirm={doClearAllData}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f6f8",
  },
  content: {
    padding: 16,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#16231a",
  },
  rowLabel: {
    fontSize: 13,
    color: "#8a978e",
    marginTop: 6,
  },
  rowValue: {
    fontSize: 15,
    color: "#16231a",
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: "#eef1ee",
    marginVertical: 10,
  },
  description: {
    fontSize: 14,
    color: "#5a6b60",
    lineHeight: 21,
  },
  dangerButton: {
    marginTop: 16,
    backgroundColor: "#c0392b",
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: "center",
  },
  dangerButtonDisabled: {
    opacity: 0.6,
  },
  dangerButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
});
