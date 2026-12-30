# 轻传 · 浏览器直传

正式站 https://share.heyluckyme.com/ 。电脑拖放或手机选文件，对方扫码或打开完整链接后逐个接收。测试可点击「用 1 MB 示例试传」。分享链接仅给信任的人，首台连接设备可以读取所选文件。10 分钟内完成配对，传输期间两边保持页面打开。断开后需重新分享。未提供离线、断点续传、旧 WindShare 协议兼容或文件中继。

## 正式版本
当前线上代码来自 dashboard/bundle.mjs。Cloudflare Workers Free 的 lucky-share-web 使用路由 share.heyluckyme.com/*，绑定独立的 D1 免费数据库 lucky-share-pair 为 DB。D1 保存配对用的加密 SDP 和临时标识，文件内容通过 WebRTC 传输。已配对时主动删除记录，过期记录不再提供读取，新建分享时清理过期记录。STUN 用于网络候选地址探测，未开通 TURN。对端可能获知公网 IP。部分网络无法直连。不支持 showSaveFilePicker 的浏览器每页接收总量限 256 MiB。支持的浏览器采用磁盘流式写入。

## 维护
从本目录运行 python dashboard/build.py 和 node dashboard/check.mjs。构建脚本将 public 下的页面、文件传输和二维码模块与 dashboard/pair.txt 和 dashboard/handler.js 组合成单文件 Worker。检查 Workers 仍为免费后，在 Cloudflare 后台的 lucky-share-web 编辑器粘贴完整 bundle.mjs 发布。若需恢复原站，仅移除该 Worker 的 share.heyluckyme.com/* 路由，保留原自定义域名。此操作不会自动恢复旧分享会话。

本层 worker.js 和 wrangler.jsonc 是初版 Durable Objects 实验配置，不用于当前生产部署。不要用它们直接覆盖 D1 版。
浏览器测试从仓库根目录运行 python browser-share/test.py，可设置 SHARE_TEST_URL 为正式地址，CHROME 为 Chrome 路径。未指定地址时使用本地 WebSocket 替身。运行需要 aiohttp、playwright。
