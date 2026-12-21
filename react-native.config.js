module.exports = {
  dependencies: {
    // onnxruntime-react-native 带有遗留的 unimodule.json，Expo autolinking 默认会跳过它，
    // 这里显式声明 Android 源码目录，确保 project(':onnxruntime-react-native') 被 include。
    'onnxruntime-react-native': {
      platforms: {
        android: {
          sourceDir: 'android',
        },
      },
    },
  },
};
