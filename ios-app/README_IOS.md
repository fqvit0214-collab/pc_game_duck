# 鸭鸭小镇（Duck Town）iOS App 构建指南

本目录是基于 **Capacitor 6** 构建的原生 iOS App 工程，与 Windows / macOS Electron 客户端复用同一套 `web-client` 渲染与 Phaser 3 游戏引擎，已内置：
- iOS Safe Area（刘海屏/灵动岛安全区适配）与 `touch-action: none` 触控点击寻路
- 完整 5 规格无透明通道 App Store 图标集（含 `1024×1024`）
- `Info.plist` 横竖屏支持与本地局域网调试配置

## 在 macOS + Xcode 上打包真机 / 上架 App Store

```bash
# 1. 在根目录构建最新 H5 产包并同步到 ios-app/www 与 ios-app/ios/App/App/public
cd duck-town
npm run build:web
npm run sync:ios

# 2. 安装 Capacitor 原生依赖并同步 Xcode 工程
cd ios-app
npm install
npx cap sync ios
npx cap open ios
```

在 Xcode 中选择开发团队签名（Signing & Capabilities），即可直接运行至 iPhone / iPad 或 Archive 提交至 App Store Connect。
