const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// 允许通过 require() 打包 ONNX 模型及其外部权重数据文件
if (!config.resolver.assetExts.includes('onnx')) {
  config.resolver.assetExts.push('onnx');
}
if (!config.resolver.assetExts.includes('data')) {
  config.resolver.assetExts.push('data');
}

module.exports = config;
