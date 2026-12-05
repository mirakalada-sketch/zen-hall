# 网上禅修堂（Zen Hall PWA）

清幽静谧的山林木构手机端禅修 PWA 应用：木质屋檐与飘动白纱、每堂 **8 席同修 + 1 导师**（满 8 人自动分堂）、纯离线 Web Audio 自然声景与开脉轮共振音乐、4 套专业呼吸引导，以及本地隐私禅修记录。

## 核心特性

- **沉浸山林禅修堂**：支持松风堂、听雨堂、栖云堂、竹影堂、清溪堂（超员自动扩展新堂口），每堂 8 席保持清幽留白，轻触空蒲团落座。
- **双模式运行**：
  - **Vercel + Upstash Redis**：全球真实多人实时占座（`SET NX EX` 防抢位、15 秒心跳、45 秒自动离座回收、满 8 人自动分堂）。
  - **GitHub Pages / 飞行模式离线**：自动优雅降级为本地氛围共修，全功能离线可用。
- **纯离线声景与脉轮音乐**：零外部音频依赖，实时合成林间鸟鸣、山涧溪水、风拂树叶、细雨以及喜马拉雅铜钵与脉轮共振（108/216/432Hz、396Hz、528Hz、852Hz、963Hz）。
- **专业呼吸引导**：内置 4-7-8 副交感安神、箱式 4-4-4-4、生理叹息深度释放、心肺共振 5.5-5.5，含起式调身与闭眼音触提示。
- **原生级 PWA**：`display: standalone` 无地址栏全屏运行、刘海屏安全区适配、Screen Wake Lock 防熄屏与 Service Worker 离线缓存。

## 在 Vercel 开启真实多人实时占座（3 步）

1. 登录 [Vercel](https://vercel.com/) → **Add New Project** → 导入本 GitHub 仓库 `mirakalada-sketch/zen-hall` 并点击 **Deploy**。
2. 在该项目的 **Storage**（或 Marketplace）中免费添加一个 **Upstash Redis** 数据库并连接到当前项目（Vercel 会自动注入 `UPSTASH_REDIS_REST_URL` 与 `UPSTASH_REDIS_REST_TOKEN` 环境变量，无需修改任何代码）。
3. 点击 **Redeploy** 重新部署，打开 Vercel 域名即可激活真实多人实时占座与满 8 人自动分堂。
