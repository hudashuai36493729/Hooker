# 真机联调 & 控件校准指南

> 手机端自动化（抖音/小红书/快手/视频号）最终必须在真机上跑。本文档说明怎么把代码部署到手机、怎么校准控件、以及防检测做了什么。

## 一、真机环境准备（小米 HyperOS 重点）

### 1. 装自动化引擎

推荐 **AutoX.js**（Auto.js 社区维护分支，兼容稳定；原版 DeekeScript 的包名 `org.autojs.autoxjs.v6` 正是 AutoX.js）：
- GitHub https://github.com/kkevsekk1/AutoX/releases（下载最新 apk）
- 备选 AutoJs6：https://download.autojs6.com

### 2. HyperOS 权限四件套（缺一不可，否则脚本跑不起来或被系统杀掉）

小米 HyperOS 会因省电/安全扫描自动关闭无障碍、杀后台，务必逐项设置：

1. **无障碍服务**：设置 → 更多设置 → 无障碍 → 已下载的应用 → AutoX.js → 开启。
   ⚠️ HyperOS 锁屏或重启后可能**自动关闭**无障碍，每次跑前确认开关还开着。
2. **悬浮窗**：设置 → 应用设置 → 应用管理 → AutoX.js → 显示在其他应用上层 → 允许。
3. **电池无限制**：设置 → 省电与电池 → 应用智能省电 → AutoX.js → 选「无限制」。
4. **自启动 + 锁后台**：应用管理 → AutoX.js → 自启动 → 允许；多任务界面把 AutoX.js 卡片下拉锁定。

### 3. 配置（已代填，一般无需改）

当前已填好，直接能用：

- `mobile/lib/protocol.js`：`HOST = "http://192.168.31.251:8080"`
- `mobile/main.js`：`CODE = "DKE-26BA-FB67-F53C"`

仅当出现下面情况才改：

- 电脑局域网 IP 变了（`ipconfig` 查 WLAN 的 IPv4）→ 改 `mobile/lib/protocol.js` 的 `HOST`
- 激活码被占用 / 失效 → 改 `mobile/main.js` 的 `CODE`（去网页端「设备」页复制新的）

### 4. 传目录到手机 + 运行

把整个 `mobile/` 目录拷到手机内部存储 `Scripts/`（AutoX.js 默认工作目录），保持 `lib/`、`tasks/`、`tools/` 子目录结构。

运行顺序：

1. **先跑 `tools/selftest.js`** 自检（无障碍 / 设备 / 存储 / 后端连通性逐项 PASS/FAIL）。
2. 全 PASS 后，再跑 `main.js`。

**日志在哪看**：AutoX.js 里点脚本的 ▶ 运行后，屏幕出现悬浮窗，点它展开就是运行日志（`[PASS]`/`[FAIL]`、`Log.i` 输出都在这里）。卡住了就把这段日志截图发回来。

### 5. 验收

跑 `main.js` 后，电脑浏览器打开 `http://localhost:8080/` →「设备」页，出现一台「在线」设备且激活码 `DKE-26BA-FB67-F53C` 变「已使用」即联调成功。之后再用 `calibrate.js` 校准控件（见第二节）。

## 二、控件校准（关键）

各 App 的控件 `desc/text/id/className` **会随版本变化**，我写的选择器是通用兜底，真机首次跑基本都要校准。步骤：

1. 打开 App，停在目标界面（如评论区）。
2. 运行 `mobile/tools/calibrate.js`，日志会打印当前屏所有可点击控件的 `desc/text/class/bounds`。
3. 把日志里看到的真实 `desc` / `text` 回填到对应任务的 `SELECTOR` 配置块：

   - 四平台评论区截流 → `mobile/tasks/task_comment.js` 顶部 `PLATFORMS` 对象（`dy/xhs/ks/wx` 四个块分别校准）
   - 四平台推荐流 → `mobile/lib/runner.js` 里的 `doComment`/`doPrivate` 的 `clickByDescOrText([...])` 候选词

   候选词数组支持多路兜底：`["评论", "评论 123"]` 会依次尝试精确 `desc`、精确 `text`、模糊 `descContains`、模糊 `textContains`，命中任一即成功。

## 三、防检测已做的（拟人化）

集中在 `mobile/lib/engine.js` 的 `Human` 模块：

| 手段 | 说明 |
|------|------|
| 点击抖动 | `Human.click(o, rate)` 在控件中心 ±12% 范围内随机偏移，模拟手指点不准 |
| 曲线滑动 | `Human.swipeUp()` 用三段折线模拟手指弧线，起点/时长随机（280~480ms） |
| 随机延迟 | `Human.delay(min,max)` / `Human.watch(minSec,maxSec)` 模拟人看内容的停顿 |
| 动作节奏 | 点赞/评论/关注/私信之间都有随机 sleep（原版 click rate=0.05 抖动思路） |
| 去重保护 | 同昵称本次会话只处理一次（`seen{}`），单视频上限 20 人 |

**仍可加强（真机观察后调）**：动作顺序随机化、时段内随机关停、设备指纹/IP 代理等。自动化营销本身违反平台协议，有封号风险，务必控制频率、小号测试。

## 四、四平台任务覆盖现状

| 平台 | 已写脚本 | 说明 |
|------|---------|------|
| 抖音 | `task_comment.js`（评论区截流）+ `runner.js`（推荐流） | 最完整，选择器最稳 |
| 小红书 | `task_comment.js`（评论区截流）+ `runner.js`（推荐流） | 评论区截流已适配（Button desc 评论/点赞、TextView 索引取昵称/内容） |
| 快手 | `task_comment.js`（评论区截流）+ `runner.js`（推荐流） | 评论区截流已适配（id comment_frame/name/comment） |
| 视频号 | `task_comment.js`（评论区截流）+ `runner.js`（推荐流） | 评论区截流已适配，但微信资源 id 为混淆名（c79/dz_/a_4 等），**必须用 calibrate.js 校准** |

## 五、联调顺序建议

1. 先跑 `tools/selftest.js` 自检（无障碍 / 设备 / 存储 / 后端连通），全 PASS 再继续。
2. 跑 `main.js` 完成「激活 → 拉配置 → 心跳」（看后端「设备」页出现设备且在线、激活码变「已使用」）。
3. **网页端下发第一个任务**：打开 `http://<电脑IP>:8080/` → 首页 → 顶部选「抖音」→ 找到「评论区截流」卡片 → 填「目标账号」（一个抖音号）+「评论关键词」→ 点「保存并运行 ▶」。
   ⚠️ `main.js` 只在启动时拉一次任务，**下发任务后必须重启 `main.js`** 才会拉到并执行。
4. 重启 `main.js` 后看日志：应出现「启动任务：评论区截流（抖音）」，随后自动刷视频 / 开评论 / 点赞 / 私信。
5. 若控件点不到，跑 `calibrate.js` 校准选择器（见第二节），把真实 `desc/text` 回填。
6. 观察后端「采集」页是否出现真实用户（UID / 昵称）、「数据统计」是否累加。

**首次建议**：目标账号先填你自己的小号测试、关键词填常见词；点赞/评论/关注/私信率都调小（如 10~20%），跑通后再逐步放开。自动化营销有封号风险，务必小号测试、控制频率。
