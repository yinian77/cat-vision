import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { deleteCatDirectory } from "@/camera/photo-service";
import { deleteCat, listCats } from "@/database/db";
import type { Cat } from "@/types/cat";

export default function HomeScreen() {
  const router = useRouter();
  const [cats, setCats] = useState<Cat[]>([]);

  // 用 useFocusEffect 每次回到页面（含删除后）都刷新列表。
  useFocusEffect(
    useCallback(() => {
      let active = true;
      listCats().then((items) => {
        if (active) setCats(items);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const handleDelete = async (cat: Cat) => {
    await deleteCat(cat.id);
    deleteCatDirectory(cat.id);
    setCats(await listCats());
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>我的猫咪</Text>
          <Text style={styles.subtitle}>先创建猫咪，再录入它的猫脸照片</Text>
        </View>
        <Pressable
          style={styles.settingsButton}
          hitSlop={8}
          onPress={() => router.push("/settings")}
        >
          <Ionicons name="settings-outline" size={22} color="#258c4b" />
        </Pressable>
      </View>

      <FlatList
        data={cats}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="paw" size={56} color="#b7c0b9" />
            <Text style={styles.emptyTitle}>还没有猫咪</Text>
            <Text style={styles.emptyText}>点击右下角「+」创建第一只猫咪</Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => router.push({ pathname: "/cat/[id]", params: { id: item.id } })}>
            <View style={styles.avatar}>
              <Ionicons name="paw" size={30} color="#258c4b" />
            </View>
            <View style={styles.cardText}>
              <Text style={styles.catName}>{item.name}</Text>
              <Text style={styles.catMeta}>创建于 {formatDate(item.createdAt)}</Text>
            </View>
            <Pressable hitSlop={8} onPress={() => handleDelete(item)} style={styles.deleteButton}>
              <Ionicons name="trash-outline" size={20} color="#c0392b" />
            </Pressable>
          </Pressable>
        )}
      />

      <Pressable style={styles.fab} onPress={() => router.push("/cat/new")}>
        <Ionicons name="add" size={28} color="#fff" />
      </Pressable>
    </SafeAreaView>
  );
}

function formatDate(timestamp: number): string {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f6f8",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  headerText: {
    flex: 1,
  },
  settingsButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#e8f5ec",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: "#16231a",
  },
  subtitle: {
    fontSize: 14,
    color: "#6b7a70",
    marginTop: 4,
  },
  list: {
    padding: 16,
    paddingBottom: 100,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#e8f5ec",
    alignItems: "center",
    justifyContent: "center",
  },
  cardText: {
    flex: 1,
    marginLeft: 14,
  },
  catName: {
    fontSize: 17,
    fontWeight: "600",
    color: "#16231a",
  },
  catMeta: {
    fontSize: 12,
    color: "#8a978e",
    marginTop: 3,
  },
  deleteButton: {
    padding: 8,
  },
  empty: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 100,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#5a6b60",
    marginTop: 16,
  },
  emptyText: {
    fontSize: 13,
    color: "#9aa79e",
    marginTop: 8,
  },
  fab: {
    position: "absolute",
    right: 20,
    bottom: 28,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#258c4b",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#258c4b",
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
});
