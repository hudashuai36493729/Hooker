/* =========================================================================
 * 获客软件 手机端 —— 入口脚本
 *
 * 流程：激活绑定 → 校验 → 拉配置（话术库）→ 启动心跳线程 → 跑任务 → 回传统计
 *
 * 用法：在 AutoJS / AutoX.js 中「导入」本目录，运行 main.js 即可。
 * 首次运行前改下面 CODE 为网页端「设备」页生成的激活码，并在
 * lib/protocol.js 里把 HOST 改成你电脑的局域网 IP。
 * ========================================================================= */
"use strict";

try { files.write("/storage/emulated/0/Scripts/started.txt", "main.js executed at " + Date.now() + "\n"); } catch (e) {}

function crash(e) {
  try {
    files.write("/storage/emulated/0/Scripts/hooker_err.txt",
      "启动失败: " + String(e) + "\n" + (e && e.stack ? e.stack : "") + "\n" +
      (e && e.fileName ? "file:" + e.fileName : "") + (e && e.lineNumber ? " line:" + e.lineNumber : ""));
  } catch (e2) {}
}

try {
  require("./lib/engine.js");
  var Protocol = require("./lib/protocol.js");
  var runner = require("./lib/runner.js");
  var commentTask = require("./tasks/task_comment.js");
  var uidTask = require("./tasks/task_uid.js");
  var videoTask = require("./tasks/task_video.js");
  var videoSearchTask = require("./tasks/task_video_search.js");
  var liveBarrageTask = require("./tasks/task_live_barrage.js");
  var PLATFORMS = require("./platforms.js");
} catch (e) { crash(e); throw e; }

var CODE = "DKE-26BA-FB67-F53C";   // ★ 激活码（已填好；若被占用，去网页端「设备」页复制新的）

function main() {
  Log.i("Hooker 手机端启动，后端 " + Protocol.HOST);
  ensureAccessibility();

  /* 1. 激活绑定 */
  if (!Protocol.isBound()) {
    var r = Protocol.bind(CODE);
    if (r.code !== 0) { Log.e("激活失败：" + r.message); return; }
    Log.i("激活成功，token=" + Protocol.token().slice(0, 12) + "...");
  } else {
    var c = Protocol.checkBind();
    if (c.code !== 0) { Log.e("校验失败：" + c.message); return; }
    Log.i("已绑定，有效期至 " + new Date(c.data.expireAt).toLocaleString());
  }

  /* 2. 拉配置（话术库 / 版本 / 功能开关） */
  var cfg = Protocol.fetchConfig();
  if (cfg.code !== 0) { Log.e("拉配置失败：" + cfg.message); return; }
  var speechLists = (cfg.data && cfg.data.speechLists) || [];
  var tasks = (cfg.data && cfg.data.tasks) || [];
  Log.i("拉取配置成功，话术 " + speechLists.length + " 条，任务 " + tasks.length + " 个");

  /* 3. 心跳线程（每 60 秒，网页端据此显示在线） */
  threads.start(function () {
    while (true) {
      var hb = Protocol.heartbeat();
      if (hb.code !== 0) Log.e("心跳失败：" + hb.message);
      sleep(60000);
    }
  });

  /* 4. 跑任务：遍历网页端下发的启用任务，按任务名分派到对应脚本 */
  if (!tasks.length) {
    Log.i("暂无下发任务：请到网页端「首页」选平台 → 找任务卡片 → 点「保存并运行」，然后重启本脚本拉取任务");
    return;
  }

  var supported = ["推荐营销", "同城营销", "垂直养号", "快速涨粉", "喜欢截流", "赞回访", "评论区截流", "视频截流", "评论截流II", "UID私信", "用户ID私信", "UID邀约", "直播间弹幕"];

  tasks.forEach(function (t) {
    var platform = PLATFORMS[t.platform];
    if (!platform) { Log.e("未知平台 " + t.platform + "（任务 " + t.title + "）"); return; }
    if (supported.indexOf(t.title) < 0) {
      Log.i("任务「" + t.title + "」暂未实现自动化脚本，跳过（当前支持推荐流/评论区截流）");
      return;
    }
    // 「评论区截流」/「视频截流」/「评论截流II」/「UID私信」/「UID邀约」走专用脚本，其余走通用推荐流脚本
    var useComment = t.title === "评论区截流";
    var useVideo = t.title === "视频截流";
    var useVideoSearch = t.title === "评论截流II";
    var useUid = t.title === "UID私信" || t.title === "用户ID私信" || t.title === "UID邀约";
    var useLive = t.title === "直播间弹幕";
    if (t.title === "UID邀约") t.params.card = true;
    var fn = useComment ? commentTask.run : (useVideo ? videoTask.run : (useVideoSearch ? videoSearchTask.run : (useUid ? uidTask.run : (useLive ? liveBarrageTask.run : runner.run))));

    threads.start(function () {
      Log.i("启动任务：" + t.title + "（" + platform.name + "）");
      var params = t.params || {};
      params.ai = !!(cfg.data && cfg.data.ai && cfg.data.ai.enabled);   // 全局 AI 话术开关（后端已配 Key 且开启）
      // 采集缓冲：攒满 5 条或距上次回传超 30 秒即批量回传
      var leadBuf = [];
      var lastLeadFlush = Date.now();
      function flushLeads() {
        if (!leadBuf.length) return;
        var arr = leadBuf.splice(0, leadBuf.length);
        lastLeadFlush = Date.now();
        var r = Protocol.reportLeads(arr);
        if (r.code === 0) Log.i("采集回传 " + arr.length + " 条（" + t.title + "）");
      }
      fn(platform, params, {
        speech: speechLists,
        report: function (counters) {
          var r = Protocol.reportStats(counters);
          if (r.code === 0) Log.i("统计已上报（" + t.title + "）：浏览" + (counters.viewVideo || counters.viewTargetVideo || 0) +
            " 赞" + counters.zan + " 评" + counters.comment +
            " 关" + counters.focus + " 私" + counters.privateMsg);
        },
        lead: function (lead) {
          leadBuf.push(lead);
          if (leadBuf.length >= 5 || Date.now() - lastLeadFlush > 30000) flushLeads();
        },
      });
    });
  });
}

try { main(); } catch (e) { crash(e); throw e; }
