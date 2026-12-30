# 轻传
独立的浏览器一对一传输页面。选中文件后，将链接私发给对方或让对方扫码。接收端选择文件，直连完成后保存。链接持有人可接收全部所选文件，请勿公开。结束或刷新页面后需要重新分享。两端保持前台和联网。手机浏览器如不支持磁盘流式写入，每页累计最多 256 MiB。支持磁盘写入的浏览器会弹出另存为对话框。

本功能不依赖原 WindShare 客户端协议。原网页链接不能直接用于此页面。新 Worker 路由覆盖 share.heyluckyme.com/*，不删除旧 Worker 或管理域名。回滚时仅删除 lucky-share-web 的该条路由，保留原自定义域名。
使用 Workers Free 和 SQLite Durable Objects 免费配额。文件走 WebRTC 数据通道，信令经 WebSocket 交换，二维码本地生成。使用 STUN 获取网络候选地址，不配置 TURN 或文件中继。连接对方可能获知公网 IP。某些运营商网络可能无法建立直连。服务不保存文件，不支持离线分享或断点续传。
部署前确认账户为 Workers Free，禁止升级或启用付费产品。在此目录运行 npx wrangler deploy。若 GitHub 自动部署，须单独核查令牌权限和套餐。测试从仓库根目录运行 python browser-share/test.py，需要 aiohttp、playwright 和 Chromium，可设置 CHROME 指向浏览器。此测试使用本地信令替身，真实 WebRTC 数据通道。
