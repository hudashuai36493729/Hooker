/* =========================================================================
 * 多平台 · 视频截流（照原版 task_dy_toker_comment2.js）
 *
 * 与「评论区截流」的区别：不搜索账号，直接按「视频链接」逐个视频打开，
 * 操作该视频评论区用户（点赞评论 → 进主页 → 有视频点赞+评论 / 无视频关注+私信）。
 *
 * 参数（由网页端「视频截流」任务下发，经 backend.js normalizeTaskParams 归一）：
 *   videoLinks  —— 视频链接（每行一个），来自 task_dy_toker_comment_video
 *   keyword     —— 评论关键词，来自 task_dy_toker_comment_kw
 *   ai          —— 是否启用 AI 话术（main.js 注入）
 * ========================================================================= */
"use strict";

require("../lib/engine.js");
var Protocol = require("../lib/protocol.js");
var C = require("./task_comment.js");   // 复用四平台选择器 + 通用动作 + extractID

var PLATFORMS = C.PLATFORMS;

function rand(min, max) { return min + Math.random() * (max - min); }
function randInt(min, max) { return Math.floor(min + Math.random() * (max - min + 1)); }

function toStrArray(v) {
  if (Array.isArray(v)) return v.map(function (x) { return String(x); });
  if (v == null || v === "") return [];
  return String(v).split(/[,，\n]/).map(function (s) { return s.trim(); }).filter(Boolean);
}

function run(platform, params, hooks) {
  params = params || {};
  hooks = hooks || {};
  var speech = hooks.speech || [];
  var report = hooks.report || function () {};
  var lead = hooks.lead || null;

  var P = PLATFORMS[platform.key] || PLATFORMS.dy;
  var links = toStrArray(params.videoLinks);
  if (!links.length) { Log.e("视频链接为空，退出视频截流任务"); return; }
  ensureAccessibility();
  App.launch(P.pkg || platform.pkg);
  System.sleep(rand(4000, 6000));   // 等抖音冷启动完成（短链跳转需抖音就绪）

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
  var keywords = String(params.keyword || "").split(/[,，、\s]+/).filter(Boolean);
  var opt = {
    likeComment: params.likeComment !== false,
    likeVideo: params.likeVideo !== false,
    commentVideo: params.commentVideo !== false,
    focus: params.focus !== false,
    dm: params.dm !== false,
  };

  var stats = { viewTargetVideo: 0, zan: 0, comment: 0, zanComment: 0, focus: 0, privateMsg: 0, viewUser: 0, lastReportAt: Date.now() };
  var seen = {};
  var totalHandled = 0;
  var restAt = randInt(15, 25);

  for (var li = 0; li < links.length; li++) {
    var link = links[li];
    Log.i("视频截流 [" + (li + 1) + "/" + links.length + "]：" + link);
    if (!App.openUrl(link, P.pkg)) { Log.e("打开视频链接失败"); continue; }   // 指定 pkg 强制 shell am start 在抖音内打开（app.openUrl 会落到搜索页）
    System.sleep(rand(9000, 11000));   // 等短链跳转 + 视频详情页加载
    stats.viewTargetVideo++;

    if (!C.openComment(P)) { Gesture.back(); continue; }

    var handled = 0;
    for (var page = 0; page < 5; page++) {
      var list = P.readComments();
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (!c.nickname || seen[c.nickname]) continue;
        if (keywords.length && !C.hitKeyword(c.content, keywords)) continue;
        seen[c.nickname] = true;

        if (opt.likeComment && c.likeTag) { Human.click(c.likeTag); stats.zanComment++; System.sleep(rand(300, 700)); }
        if (!C.intoUserPage(c)) { C.backHome(); continue; }
        stats.viewUser++;
        System.sleep(rand(800, 1500));
        if (C.isPrivate()) { C.backHome(); continue; }
        var uid = C.getUID(P);

        if (P.hasVideos()) {
          if (opt.likeVideo && C.doLikeVideo(P)) stats.zan++;
          if (opt.commentVideo && (ai || comments.length) && C.doCommentVideo(P, genText(1, c.content))) stats.comment++;
        } else {
          if (opt.focus && C.doFocus(P)) stats.focus++;
          if (opt.dm && (ai || privates.length) && C.doPrivateMsg(P, genText(0, c.nickname))) stats.privateMsg++;
        }

        if (lead) lead({ platform: platform.key, uid: uid, nickname: c.nickname, content: c.content, source: "视频截流" });
        C.backHome();
        System.sleep(rand(600, 1000));
        handled++;
        if (handled >= 20) break;
      }
      if (handled >= 20) break;
      C.swipeCommentUp();
    }

    if (handled > 0) {
      totalHandled += handled;
      if (totalHandled >= restAt) { Human.rest(30, 120); totalHandled = 0; restAt = randInt(15, 25); }
    }

    Gesture.back();   // 关评论区
    System.sleep(rand(800, 1200));

    if (Date.now() - stats.lastReportAt > 30000) {
      report({ viewTargetVideo: stats.viewTargetVideo, zan: stats.zan, comment: stats.comment, zanComment: stats.zanComment, focus: stats.focus, privateMsg: stats.privateMsg, viewUser: stats.viewUser });
      stats.lastReportAt = Date.now();
    }

    // 退出当前视频（原版 back(2) + backApp），准备下一条链接
    Gesture.back();
    System.sleep(rand(1500, 2500));
    Gesture.back();
    System.sleep(rand(1500, 2500));
  }

  report({ viewTargetVideo: stats.viewTargetVideo, zan: stats.zan, comment: stats.comment, zanComment: stats.zanComment, focus: stats.focus, privateMsg: stats.privateMsg, viewUser: stats.viewUser });
  Log.i("视频截流任务完成，共处理 " + links.length + " 条链接");
}

module.exports = { run: run };
