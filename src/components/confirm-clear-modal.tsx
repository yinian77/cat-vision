import { useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

interface ConfirmClearModalProps {
  visible: boolean;
  title: string;
  message: string;
  onCancel: () => void;
  onConfirm: () => void;
}

const CONFIRM_WORD = "清除";

/** 危险操作的二次确认弹窗：必须输入「清除」才能点最终确认。 */
export default function ConfirmClearModal({
  visible,
  title,
  message,
  onCancel,
  onConfirm,
}: ConfirmClearModalProps) {
  const [text, setText] = useState("");

  const canConfirm = text.trim() === CONFIRM_WORD;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.backdrop}>
        <View style={styles.dialog}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <Text style={styles.hint}>
            请输入「{CONFIRM_WORD}」以确认此操作
          </Text>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={setText}
            placeholder={CONFIRM_WORD}
            placeholderTextColor="#a8b3ab"
            autoCorrect={false}
          />
          <View style={styles.actions}>
            <Pressable style={styles.cancelButton} onPress={onCancel}>
              <Text style={styles.cancelText}>取消</Text>
            </Pressable>
            <Pressable
              style={[styles.confirmButton, !canConfirm && styles.confirmDisabled]}
              onPress={canConfirm ? onConfirm : undefined}
              disabled={!canConfirm}
            >
              <Text style={styles.confirmText}>确认清除</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  dialog: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 22,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: "#16231a",
  },
  message: {
    fontSize: 14,
    color: "#5a6b60",
    lineHeight: 20,
    marginTop: 10,
  },
  hint: {
    fontSize: 13,
    color: "#c0392b",
    marginTop: 18,
  },
  input: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#e2e7e3",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: "#16231a",
  },
  actions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 22,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: "#eef1ee",
    alignItems: "center",
  },
  cancelText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#5a6b60",
  },
  confirmButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: "#c0392b",
    alignItems: "center",
  },
  confirmDisabled: {
    backgroundColor: "#e6b4ad",
  },
  confirmText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#fff",
  },
});
