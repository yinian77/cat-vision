import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { createCat } from '@/database/db';

export default function NewCatScreen() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('请输入名字', '给猫咪起个名字吧。');
      return;
    }
    setSaving(true);
    try {
      const cat = await createCat(trimmed);
      router.replace({ pathname: '/cat/[id]', params: { id: cat.id } });
    } catch (error) {
      console.error('Create cat failed:', error);
      Alert.alert('创建失败', '请稍后重试。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={styles.content}>
        <Text style={styles.label}>猫咪名字</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="例如：橘座"
          placeholderTextColor="#a8b3ab"
          maxLength={30}
          autoFocus
        />
        <Text style={styles.hint}>创建后就可以为它录入猫脸照片了。</Text>

        <Pressable
          style={[styles.button, saving && styles.buttonDisabled]}
          onPress={handleCreate}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>创建并开始录入</Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f6f8',
  },
  content: {
    padding: 20,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    color: '#16231a',
    marginBottom: 10,
  },
  input: {
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 17,
    color: '#16231a',
    borderWidth: 1,
    borderColor: '#e2e7e3',
  },
  hint: {
    fontSize: 13,
    color: '#8a978e',
    marginTop: 12,
  },
  button: {
    marginTop: 32,
    backgroundColor: '#258c4b',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
