# Antigravity 汉化管理面板增强版

基于 [antigravity-cn-community / Antigravity-Chinese-Localization](https://github.com/antigravity-cn-community/Antigravity-Chinese-Localization) 的非官方衍生版，主要解决 GitHub 接口限流、汉化包下载慢和 macOS 启动不便的问题。

**[下载 Windows 版](https://github.com/DF315000/Antigravity-Chinese-Localization-Enhanced/releases/latest/download/Antigravity-Windows.zip)** · **[下载 macOS 版](https://github.com/DF315000/Antigravity-Chinese-Localization-Enhanced/releases/latest/download/Antigravity-macOS.zip)** · [文件校验值](SHA256SUMS.txt)

## 来源与版本

原作者 aabbWei 及 antigravity-cn-community 贡献者，保留原 [MIT 许可与版权声明](LICENSE)。感谢上游的翻译、补丁和安装恢复工具。增强版由 [DF315000](https://github.com/DF315000) 整理发布，与 Google 及上游团队无隶属关系。

基线为 [v2.34.0（1d9f173）](https://github.com/antigravity-cn-community/Antigravity-Chinese-Localization/tree/1d9f173327a6e1390b7e6daf338b21d680fb0bff)。本仓库为独立源码快照，原项目历史见 [上游变更记录](CHANGELOG.md)。增强版标签 v2.34.0-enhanced.1 表示面板版本。内置 app.asar.ready 沿用上游 v2.34.0，在线列表仍从上游读取。请按客户端版本选择对应补丁，版本不符时不要强制覆盖。

## 使用方法

1. 安装 [Node.js](https://nodejs.org/) 18.18.0 或更高版本。保存工作后完整解压对应平台的 ZIP。
2. Windows 双击“双击运行汉化.bat”，macOS 双击“双击运行汉化.command”。若 Mac 解压后丢失执行权限，可在所在目录执行 `chmod +x 双击运行汉化.command`。
3. 保留终端窗口，浏览器打开 [本机管理面板](http://127.0.0.1:3388/)。选择与客户端匹配的版本，下载并安装。安装可能关闭客户端，请先保存工作。
4. “一键更新汉化”用于离线恢复本地同版本补丁。更新面板本身请从本仓库重新下载。

## 相对上游的修改

| 文件 | 改动 |
| --- | --- |
| localize.js | 更新检查和版本列表共用请求，按首页带附件的正式版判断更新。可选读取 GITHUB_TOKEN 或 .github-token，仅发送到官方 API。 |
| release-manager.js | 合并并发查询，前 20 页磁盘缓存 30 分钟，支持主动刷新。区分额度耗尽与普通 403，显示重试时间，在线渠道均失败时保留历史列表。 |
| src/github-releases.js | API 不可用时读取上游 GitHub 发布页，按版本核对附件、大小和 SHA-256。无需令牌，首次运行也可使用。 |
| src/fast-download.js | 对至少 2 MiB 的文件同时试读 GitHub 直连和 gh-proxy.com，首个完整分片优先。每片 1 MiB，最多四路并发，支持换线、复用完整分片和退回直连。 |
| index.html | 显示列表来源、缓存时间、额度、线路、并发数、速度及预计剩余时间。 |
| 双击运行汉化.command | 新增 Mac 面板启动入口，查找 Node.js，等待服务可用后打开浏览器。 |
| tests/release-manager.test.js | 增加限流、网页回退、重启、分片异常、续传和校验测试。 |

## 使用限制与验证

- 第三方代理参与测速时能看到请求来源和公开附件地址。校验信息从 GitHub 官方获取，校验失败的文件不会进入可安装缓存。请勿分享令牌文件。
- GitHub 网页结构改变、网络不可达或缺少官方摘要时仍可能无法下载。网页模式下选中下载后才确认附件可用性。此前完整下载的包可在本地缓存列表安装。
- Windows 下实测 API 剩余额度为 0 时，从空缓存读取 20 个版本并下载 v2.42.0，摘要校验通过。Mac 包已检查执行位和服务启动，尚未在 macOS 真机验证。
- 下载与安装专项测试可运行 `node --test tests/release-manager.test.js tests/package-installer.test.js`。完整回归需将上游基线的 extracted 目录放入项目根目录后运行 `npm test`。在上游基线环境覆盖增强版文件后，57 组回归全部通过。