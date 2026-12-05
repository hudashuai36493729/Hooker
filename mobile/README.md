# 获客软件 · 手机端（AutoJS / AutoX.js 自动化包）

这是三端架构中的**手机端**：跑在安卓手机上，用无障碍服务模拟真人刷抖音 / 小红书 / 快手 / 视频号，自动点赞、评论、关注、私信，并把设备状态与统计数据回传到你的后端（网页端「设备」页就能看到）。

## 目录

```
main.js              入口：激活 → 校验 → 拉配置 → 心跳 → 跑任务
lib/engine.js        自动化引擎兼容层（App/Device/UiSelector/Gesture/System/Storage/Log）
lib/protocol.js      配对协议客户端（/dke/login /dke/checkBind /dkee/config /dke/reportStats /dke/heartbeat）
tasks/task_dy_toker.js  抖音·推荐营销 示例任务
```

## 前置条件

1. 安卓手机安装 [AutoX.js](https://github.com/kkevsekk1/AutoX/releases)（推荐，兼容稳定；原版 DeekeScript 即用 AutoX.js）或 [AutoJs6](https://download.autojs6.com)（备选）。
2. 手机开启「无障碍服务」并授权给 AutoJS。
3. 手机和电脑连**同一个 WiFi**。

## 三步跑起来

### ① 启动后端

电脑上（后端必须能被手机访问到）：

```bash
node server.js
```

后端默认监听 `0.0.0.0:8080` 吗？——**默认只监听所有网卡的 8080**（Node `listen(PORT)` 会监听所有接口），手机用电脑的局域网 IP 即可访问。查电脑 IP：`ipconfig`（Windows）里的 IPv4 地址，例如 `192.168.1.100`。

### ② 改两处配置

- `mobile/lib/protocol.js`：把 `HOST` 改成 `http://<电脑局域网IP>:8080`
- `mobile/main.js`：把 `CODE` 改成网页端「设备」页生成的激活码（或后端首次启动时终端打印的演示码）

### ③ 导入并运行

1. 把 `mobile/` 目录拷到手机（AutoJS 的脚本目录下）。
2. AutoJS 里点开 `main.js` → 运行。
3. 首次运行会申请无障碍权限，允许后即可。

运行后打开网页端 `http://localhost:8080/` 的「设备」页，能看到这台手机「在线」、今日点赞/评论/私信/关注实时上涨、激活码变「已使用」。

## 关键说明

- **防检测随机化**：任务脚本所有操作都带随机抖动（观看时长 3~8 秒、滑动幅度/时长随机、动作概率随机），贴近真人。频率类参数（点赞/评论/关注/私信概率）在 `task_dy_toker.js` 里调 `chance(0.5)` 等即可。
- **控件选择器需校准**：抖音等 App 的按钮 desc/text 会随版本变，`task_dy_toker.js` 里的「赞 / 评论 / 关注 / 私信」是常见值，如点不到，用 AutoJS 悬浮窗的「控件分析」抓到当前版本的真实 desc/text 替换即可。
- **封号风险**：任何自动化都有封号风险，建议小号 + 低频 + 模拟真人节奏，切勿 7×24 高频跑。
- **更多任务**：照 `task_dy_toker.js` 的样子在 `tasks/` 下新增（如小红书 `task_xhs_toker.js`），在 `main.js` 里 `require` 并用 `threads.start()` 并行启动即可。任务参数（频率/关键词/性别/年龄/时段）可直接从 `js/config.js` 网页端的表单取值下发。

## 配对协议

手机端 ↔ 后端交互完全照 [../docs/API.md](../docs/API.md)：

```
激活   POST /dke/login      (激活码 → token)
校验   POST /dke/checkBind  (token 有效性)
配置   GET  /dkee/config    (拉话术库/版本)
统计   POST /dke/reportStats(8 项计数回传)
心跳   POST /dke/heartbeat  (在线状态)
```

token 持久化在手机本地，重启脚本不丢；到期后重新绑定即可。
