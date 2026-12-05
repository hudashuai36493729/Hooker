/* =========================================================================
 * 抖音 · 推荐营销（示例任务）
 * 照原版 tasks/task_dy_toker.js 的行为：刷推荐流 → 随机 点赞/评论/关注/私信。
 *
 * ★ 控件选择器（desc/text）会随抖音版本变化，需在真机上用 AutoJS 的
 *   「悬浮窗分析」或 `className().find()` 打印当前页控件来校准。
 * ========================================================================= */
"use strict";
require("../lib/engine.js");

var PKG = "com.ss.android.ugc.aweme";   // 抖音包名

/* 随机工具：0~1 之间带抖动（防检测） */
function rand(min, max) { return min + Math.random() * (max - min); }
function chance(p) { return Math.random() < p; }

/* 点赞：常见 desc 为「赞」或「点赞」 */
function doLike() {
  return clickByDescOrText(["赞", "点赞"]);
}

/* 评论：点「评论」→ 输入框 → 发话术 → 发送 */
function doComment(speech) {
  if (!clickByDescOrText(["评论"])) return false;
  System.sleep(800);
  // 输入框（不同版本 desc 不同，常见「说点什么…」/「添加评论」，用 EditText 兜底）
  var box = null;
  try {
    box = new UiSelector().desc("说点什么").findOne() || className("android.widget.EditText").findOne();
  } catch (e) {}
  if (!box) { Gesture.back(); return false; }
  box.click();
  System.sleep(400);
  box.setText(speech);        // AutoJS UiObject 可直接 setText
  System.sleep(300);
  return clickByDescOrText(["发送"]);
}

/* 关注：常见 text 为「关注」 */
function doFollow() {
  return clickByDescOrText(["关注"]);
}

/* 私信：进主页 → 点「私信」→ 发话术 → 发送（选择器需按版本校准） */
function doPrivate(speech) {
  // 点作者头像进入主页（头像 desc 通常为空，这里用坐标近似点击右上角区域）
  var w = Device.width, h = Device.height;
  Gesture.click(w * 0.5, h * 0.08);
  System.sleep(1200);
  if (!clickByDescOrText(["私信"])) { Gesture.back(); return false; }
  System.sleep(800);
  var box = null;
  try { box = className("android.widget.EditText").findOne(); } catch (e) {}
  if (!box) { Gesture.back(); Gesture.back(); return false; }
  box.click(); System.sleep(400); box.setText(speech); System.sleep(300);
  clickByDescOrText(["发送"]);
  Gesture.back();
  return true;
}

/* 上滑到下一个视频（从屏幕下 1/3 滑到上 1/3，随机时长） */
function nextVideo() {
  var w = Device.width, h = Device.height;
  Gesture.swipe(w / 2 + rand(-40, 40), h * 0.78, w / 2 + rand(-40, 40), h * 0.25, rand(250, 450));
}

/* 主运行函数：cfg = { speech:[{type,content}], report:fn(counters) } */
function run(cfg) {
  ensureAccessibility();
  App.launch(PKG);

  var comments = (cfg.speech || []).filter(function (s) { return s.type === 0; });
  var privates = (cfg.speech || []).filter(function (s) { return s.type === 1; });
  var pick = function (list) { return list.length ? list[Math.floor(Math.random() * list.length)].content : ""; };

  var stats = { viewVideo: 0, zan: 0, comment: 0, focus: 0, privateMsg: 0, lastReportAt: Date.now() };

  while (true) {
    // 防检测：随机观看时长 3~8 秒
    System.sleep(rand(3000, 8000));
    stats.viewVideo++;

    // 随机点赞（50%）
    if (chance(0.5) && doLike()) stats.zan++;

    // 随机评论（30%）
    if (chance(0.3) && comments.length && doComment(pick(comments))) stats.comment++;

    // 随机关注（10%）
    if (chance(0.1) && doFollow()) stats.focus++;

    // 随机私信（5%）
    if (chance(0.05) && privates.length && doPrivate(pick(privates))) stats.privateMsg++;

    // 累计 30 秒或动作较多时，回传一次统计
    if (Date.now() - stats.lastReportAt > 30000) {
      if (cfg.report) cfg.report({
        viewVideo: stats.viewVideo, zan: stats.zan, comment: stats.comment,
        focus: stats.focus, privateMsg: stats.privateMsg,
      });
      stats.lastReportAt = Date.now();
    }

    nextVideo();
    System.sleep(rand(600, 1200));
  }
}

module.exports = { run: run, PKG: PKG };
