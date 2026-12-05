/* =========================================================================
 * 获客软件 手机端 —— 通用推荐流任务执行器（四平台共用）
 *
 * 支持抖音/小红书/快手/视频号的「推荐营销 / 同城营销」类任务：
 *   刷推荐流 → 随机观看 → 按频率 点赞/评论/关注/私信 → 回传统计。
 *
 * 参数来自网页端下发（/dkee/config 的 tasks[].params，已由 backend.js 归一化）：
 *   watchSeconds 观看时长秒数；keyword 关键词（逗号分隔，可空）；
 *   likeRate / commentRate / focusRate / privateRate 百分比（0-100）；
 *   sex / minAge / maxAge 筛选（占位，真机需 OCR 或账号资料匹配）；
 *   hours 允许运行的小时数组（空=全天）。
 *
 * ★ 控件 desc/text 会随 App 版本变化，需在真机上用 AutoJS「悬浮窗分析」校准。
 * ========================================================================= */
"use strict";
var E = require("./engine.js");

function rand(min, max) { return min + Math.random() * (max - min); }
function randInt(min, max) { return Math.floor(min + Math.random() * (max - min + 1)); }
function chance(p) { return Math.random() * 100 < p; }
function num(v, d) { var n = parseFloat(v); return isNaN(n) ? d : n; }

function toStrArray(v) {
  if (Array.isArray(v)) return v.map(function (x) { return String(x); });
  if (v == null || v === "") return [];
  return String(v).split(/[,，\n]/).map(function (s) { return s.trim(); }).filter(Boolean);
}

function inHours(hours) {
  var h = String(new Date().getHours());
  return !hours.length || hours.indexOf(h) >= 0;
}

/* 尽力匹配关键词（AutoJS 原生 textContains/descContains，命中任一即算目标） */
function findByTextContains(kw) {
  try {
    return !!textContains(kw).findOnce() || !!descContains(kw).findOnce();
  } catch (e) { return false; }
}

/* 评论：点「评论」→ 输入框 → 话术 → 发送 */
function doComment(speech) {
  if (!E.clickByDescOrText(["评论"])) return false;
  E.System.sleep(800);
  var box = new E.UiSelector().desc("说点什么").findOne() ||
            new E.UiSelector().className("android.widget.EditText").findOne();
  if (!box) { E.Gesture.back(); return false; }
  E.Human.click(box); E.Human.delay(300, 600); box.setText(speech); E.Human.delay(200, 500);
  return E.clickByDescOrText(["发送", "发布"]);
}

/* 私信：进主页 → 私信 → 话术 → 发送 */
function doPrivate(speech) {
  var w = E.Device.width, h = E.Device.height;
  E.Gesture.click(w * 0.5, h * 0.08);
  E.System.sleep(1200);
  if (!E.clickByDescOrText(["私信"])) { E.Gesture.back(); return false; }
  E.System.sleep(800);
  var box = new E.UiSelector().className("android.widget.EditText").findOne();
  if (!box) { E.Gesture.back(); E.Gesture.back(); return false; }
  E.Human.click(box); E.Human.delay(300, 600); box.setText(speech); E.Human.delay(200, 500);
  E.clickByDescOrText(["发送"]);
  E.Gesture.back();
  return true;
}

function nextVideo() {
  E.Human.swipeUp();   // 拟人曲线滑动，防检测
}

/* run(platform, params, hooks)
 *   platform: platforms.js 里的一项（{name, pkg}）
 *   params:   网页端下发的归一化参数（见文件头注释）
 *   hooks:    { speech:[{type,content}], report:fn(counters) } */
function run(platform, params, hooks) {
  params = params || {};
  hooks = hooks || {};
  var speech = hooks.speech || [];
  var report = hooks.report || function () {};

  var likeRate = num(params.likeRate, 50);
  var commentRate = num(params.commentRate, 30);
  var focusRate = num(params.focusRate, 10);
  var privateRate = num(params.privateRate, 5);
  var watchSeconds = Math.max(2, Math.round(num(params.watchSeconds, 10)));
  var keywords = toStrArray(params.keyword);
  var hours = toStrArray(params.hours);

  var comments = speech.filter(function (s) { return s.type === 0; });
  var privates = speech.filter(function (s) { return s.type === 1; });
  var pick = function (list) { return list.length ? list[Math.floor(Math.random() * list.length)].content : ""; };

  var stats = { viewVideo: 0, viewTargetVideo: 0, zan: 0, comment: 0, focus: 0, privateMsg: 0, lastReportAt: Date.now() };

  E.ensureAccessibility();
  try { E.App.launch(platform.pkg); } catch (e) {}
  E.System.sleep(3000);
  E.Log.i("任务启动：" + platform.name + "（点赞" + likeRate + "% 评论" + commentRate +
    "% 关注" + focusRate + "% 私信" + privateRate + "% 时段" + (hours.length ? hours.join(",") : "全天") + "）");

  var cycle = 0;
  var restAt = randInt(8, 15);   // 防检测：每 8~15 个视频随机长休息一次
  while (true) {
    if (!inHours(hours)) { E.System.sleep(30000); continue; }

    cycle++;
    // 防检测：每随机 N 次操作后随机长休息一次（模拟人疲劳，避免 24h 无间断）
    if (cycle >= restAt) {
      E.Human.rest(20, 90);
      cycle = 0;
      restAt = randInt(8, 15);
    }

    // 随机观看（防检测：基础时长 + 0~50% 抖动）
    var watch = watchSeconds + Math.floor(rand(0, watchSeconds * 0.5));
    E.System.sleep(watch * 1000);
    stats.viewVideo++;

    // 概率抖动（防检测：每轮 ±15%，避免固定频率形成规律）
    var like = E.Human.jitter(likeRate, 15);
    var comment = E.Human.jitter(commentRate, 15);
    var focus = E.Human.jitter(focusRate, 15);
    var privateRate2 = E.Human.jitter(privateRate, 15);

    // 关键词筛选：命中任一关键词才算目标视频（关键词为空则不过滤）
    if (!keywords.length || keywords.some(findByTextContains)) stats.viewTargetVideo++;

    if (chance(like) && E.clickByDescOrText(["赞", "点赞"])) stats.zan++;
    if (chance(comment) && comments.length && doComment(pick(comments))) stats.comment++;
    if (chance(focus) && E.clickByDescOrText(["关注"])) stats.focus++;
    if (chance(privateRate2) && privates.length && doPrivate(pick(privates))) stats.privateMsg++;

    if (Date.now() - stats.lastReportAt > 30000) {
      report({
        viewVideo: stats.viewVideo, viewTargetVideo: stats.viewTargetVideo,
        zan: stats.zan, comment: stats.comment, focus: stats.focus, privateMsg: stats.privateMsg,
      });
      stats.lastReportAt = Date.now();
    }

    nextVideo();
    E.System.sleep(randInt(800, 2200));
  }
}

module.exports = { run: run };
