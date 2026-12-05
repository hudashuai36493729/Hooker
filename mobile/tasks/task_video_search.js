/* =========================================================================
 * 多平台 · 评论截流II（照原版 task_dy_toker_video.js）
 *
 * 与「评论区截流」的区别：不搜账号，而是按「视频搜索关键词」搜视频，
 * 对搜索结果的每个视频评论区，按概率执行单一动作（赞评论/回复评论/私信/关注），
 * 另有「回复作品首评」独立概率。
 *
 * 参数（backend.js normalizeTaskParams 归一，或从 params._raw 直读）：
 *   videoSearchTitle    —— 视频搜索关键词  task_dy_toker_live_video_title
 *   videoSearchKw       —— 评论关键词      task_dy_toker_live_video_comment_keyword
 *   videoSearchZanRate / BackRate / PrivateRate / FocusRate / FirstRate —— 概率
 *   videoSearchInterval —— 操作间隔（秒）
 * ========================================================================= */
"use strict";

require("../lib/engine.js");
var Protocol = require("../lib/protocol.js");
var C = require("./task_comment.js");   // 复用四平台选择器 + 通用动作

var PLATFORMS = C.PLATFORMS;

function rand(min, max) { return min + Math.random() * (max - min); }
function randInt(min, max) { return Math.floor(min + Math.random() * (max - min + 1)); }

// 视频搜索结果的「视频」tab（dy 用 Button，xhs/ks/wx 用 TextView，兜底通用）
function videoTab() {
  return new UiSelector().idContains("text1").className("android.widget.Button").text("视频").findOne() ||
         new UiSelector().className("android.widget.TextView").text("视频").findOne();
}

// 是否直播中（直播视频不进评论截流）
function isLiving() {
  if (new UiSelector().text("点击进入直播间").findOne()) return true;
  var t = new UiSelector().descContains("直播中").findOne();
  return !!t;
}

function run(platform, params, hooks) {
  params = params || {};
  hooks = hooks || {};
  var speech = hooks.speech || [];
  var report = hooks.report || function () {};
  var lead = hooks.lead || null;
  var raw = params._raw || {};

  var P = PLATFORMS[platform.key] || PLATFORMS.dy;
  var searchKw = params.videoSearchTitle || raw.task_dy_toker_live_video_title || "";
  var commentKw = params.videoSearchKw || raw.task_dy_toker_live_video_comment_keyword || "";
  if (!searchKw) { Log.e("视频搜索关键词为空，退出评论截流II"); return; }
  if (!commentKw) { Log.e("评论关键词为空，退出评论截流II"); return; }

  ensureAccessibility();
  App.launch(P.pkg || platform.pkg);

  // 概率（归一化后各动作之和 ≤ 1，其余比例什么都不做）
  function num(v) { var n = parseInt(v, 10); return isNaN(n) ? 0 : Math.max(0, Math.min(100, n)); }
  var zanR = num(params.videoSearchZanRate !== undefined ? params.videoSearchZanRate : raw.task_dy_toker_live_video_zan_comment_rate);
  var backR = num(params.videoSearchBackRate !== undefined ? params.videoSearchBackRate : raw.task_dy_toker_live_video_comment_comment_rate);
  var privR = num(params.videoSearchPrivateRate !== undefined ? params.videoSearchPrivateRate : raw.task_dy_toker_live_video_private_rate);
  var focusR = num(params.videoSearchFocusRate !== undefined ? params.videoSearchFocusRate : raw.task_dy_toker_live_video_focus_rate);
  var firstR = num(params.videoSearchFirstRate !== undefined ? params.videoSearchFirstRate : raw.task_dy_toker_live_video_comment_first_comment_rate);
  var sleepSec = num(params.videoSearchInterval !== undefined ? params.videoSearchInterval : raw.task_dy_toker_live_video_second) || 5;

  var comments = speech.filter(function (s) { return s.type === 0; });
  var privates = speech.filter(function (s) { return s.type === 1; });
  var pick = function (list) { return list.length ? list[Math.floor(Math.random() * list.length)].content : ""; };
  var ai = !!params.ai;
  var genText = function (type, material) {
    if (!ai) return type === 0 ? pick(privates) : pick(comments);
    try {
      var r = Protocol.generateAI(type, material, platform.key);
      if (r && r.code === 0 && r.data && r.data.text) return r.data.text;
    } catch (e) { Log.e("AI 话术生成失败：" + e); }
    return type === 0 ? pick(privates) : pick(comments);
  };
  var keywords = String(commentKw).split(/[,，、\s]+/).filter(Boolean);

  var stats = { viewVideo: 0, viewTargetVideo: 0, zan: 0, comment: 0, zanComment: 0, focus: 0, privateMsg: 0, lastReportAt: Date.now() };
  var seen = {};
  var totalHandled = 0;
  var restAt = randInt(15, 25);

  // 进入搜索页 → 输入关键词 → 切视频 tab
  clickByDescOrText(["搜索", "搜索栏", "search"]);
  System.sleep(rand(1000, 1800));
  var box = P.searchBox();
  if (!box) { Log.e("找不到搜索框"); return; }
  box.setText(searchKw);
  System.sleep(rand(800, 1300));
  clickByDescOrText(P.searchBtn);
  System.sleep(rand(3500, 5000));
  var vt = videoTab();
  if (vt) { Human.click(vt); System.sleep(rand(2500, 4000)); }

  var consecutiveSkip = 0;
  var MAX = 20;   // 最多处理 20 条目标评论，避免单视频停太久

  while (true) {
    System.sleep(rand(4000, 6000));
    if (isLiving()) { C.backHome(); continue; }   // 直播跳过

    stats.viewVideo++;
    if (!C.openComment(P)) { if (++consecutiveSkip > 3) break; P.nextVideo(); continue; }
    System.sleep(rand(2000, 3000));
    stats.viewTargetVideo++;

    var handled = 0;
    var firstComment = true;
    for (var page = 0; page < 5; page++) {
      var list = P.readComments();
      if (!list.length) break;

      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (!c.nickname || !c.content) continue;

        // 回复作品首评（独立概率，且只对第一条评论触发一次）
        if (firstComment && Math.random() * 100 <= firstR) {
          C.backMsg(c, genText(0, c.content));
          stats.comment++;
          firstComment = false;
          System.sleep(rand(800, 1500));
          continue;
        }
        firstComment = false;

        if (keywords.length && !C.hitKeyword(c.content, keywords)) continue;
        if (seen[c.nickname]) continue;
        seen[c.nickname] = true;

        var op = Math.random();
        var cum = zanR / 100;
        if (op < cum) {
          // 赞评论
          if (c.likeTag) { Human.click(c.likeTag); stats.zanComment++; }
        } else if (op < cum + backR / 100) {
          // 回复评论
          if (C.backMsg(c, genText(0, c.content))) stats.comment++;
        } else if (op < cum + (backR + privR) / 100) {
          // 进主页私信
          if (C.intoUserPage(c)) {
            System.sleep(rand(800, 1500));
            stats.viewUser = (stats.viewUser || 0) + 1;
            if (!C.isPrivate() && (ai || privates.length) && C.doPrivateMsg(P, genText(1, c.nickname))) stats.privateMsg++;
            C.backHome();
          }
        } else if (op < cum + (backR + privR + focusR) / 100) {
          // 进主页关注
          if (C.intoUserPage(c)) {
            System.sleep(rand(800, 1500));
            if (!C.isPrivate() && C.doFocus(P)) stats.focus++;
            C.backHome();
          }
        }
        // 其余比例：只标记不操作

        if (lead) lead({ platform: platform.key, uid: "", nickname: c.nickname, content: c.content, source: "评论截流II" });
        System.sleep(rand(sleepSec * 1000, sleepSec * 1000 + 800));
        handled++;
        if (handled >= MAX) break;
      }
      if (handled >= MAX) break;
      C.swipeCommentUp();
    }

    if (handled > 0) {
      totalHandled += handled;
      if (totalHandled >= restAt) { Human.rest(30, 120); totalHandled = 0; restAt = randInt(15, 25); }
    }

    Gesture.back();   // 关评论区
    System.sleep(rand(1000, 1800));
    if (Date.now() - stats.lastReportAt > 30000) {
      report({ viewVideo: stats.viewVideo, viewTargetVideo: stats.viewTargetVideo, zanComment: stats.zanComment, comment: stats.comment, focus: stats.focus, privateMsg: stats.privateMsg });
      stats.lastReportAt = Date.now();
    }
    if (++consecutiveSkip === 0 && handled === 0) consecutiveSkip++;
    P.nextVideo();
  }

  report({ viewVideo: stats.viewVideo, viewTargetVideo: stats.viewTargetVideo, zanComment: stats.zanComment, comment: stats.comment, focus: stats.focus, privateMsg: stats.privateMsg });
  Log.i("评论截流II任务结束");
}

module.exports = { run: run };
