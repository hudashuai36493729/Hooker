/* =========================================================================
 * 多平台 · UID私信（照原版 task_dy_toker_uid.js / task_xhs_toker_uid.js）
 *
 * 通过 UID 用 deep link 直达用户主页 → 关注 / 私信。区别于评论区截流：不读评论，
 * 直接按 UID 列表批量操作，是最直接的「精准私信」拓客方式。
 *
 * run(platform, params, hooks)
 *   platform: { key, name, pkg }
 *   params:   { uidAccounts, uidInterval, uidOps, ai }
 *   hooks:    { speech:[{type,content}], report:fn(counters), lead:fn(lead) }
 * ========================================================================= */
"use strict";
require("../lib/engine.js");
var Protocol = require("../lib/protocol.js");
var CommentTask = require("./task_comment.js");

function rand(min, max) { return min + Math.random() * (max - min); }
function randInt(min, max) { return Math.floor(min + Math.random() * (max - min + 1)); }
function num(v, d) { var n = parseFloat(v); return isNaN(n) ? d : n; }

function toStrArray(v) {
  if (Array.isArray(v)) return v.map(function (x) { return String(x); });
  if (v == null || v === "") return [];
  return String(v).split(/[,，\n]/).map(function (s) { return s.trim(); }).filter(Boolean);
}

/* 各平台 user 主页 deep link 前缀（真机校准改这里） */
var UID_SCHEME = {
  dy: "snssdk1128://user/profile/",   // 抖音（原版 task_dy_toker_uid.js）
  xhs: "xhsdiscover://user/",         // 小红书（原版 task_xhs_toker_uid.js）
  ks: "kwai://profile/",              // 快手
  wx: "finder://user/",               // 视频号（微信未公开稳定 user deep link，需真机确认）
};

/* 私信：进私信页 → 话术 → 发送（照原版 User.js privateMsg 精简） */
function doPrivateMsg(speech) {
  // 真机实测：主页「发私信」按钮被顶部固定导航栏搜索框覆盖，点它会误入搜索页。
  // 可靠入口是顶部栏左侧「私信」图标（desc="私信"，centerX<0.5W 且 centerY<0.1H）。
  var entered = false;
  try {
    var els = new UiSelector().desc("私信").find();
    for (var i = 0; i < els.length; i++) {
      var b = els[i].bounds();
      if (b && b.centerX() < Device.width * 0.5 && b.centerY() < Device.height * 0.1) {
        Human.click(els[i]); entered = true; break;
      }
    }
  } catch (e) {}
  if (!entered) entered = clickByDescOrText(["发私信", "私信", "发消息"]);
  if (!entered) return false;
  System.sleep(rand(700, 1000));
  var box = new UiSelector().className("android.widget.EditText").findOne();
  if (!box) { Gesture.back(); return false; }
  Human.click(box);
  System.sleep(rand(300, 600));
  box.setText(speech);
  System.sleep(rand(200, 500));
  var ok = clickByDescOrText(["发送"]);
  Gesture.back();
  return ok;
}

function doFocus() {
  try {
    // 已关注则跳过（真机 text=「PLACEHOLDER1已关注PLACEHOLDER2」，避免点到取关）
    if (new UiSelector().textContains("已关注").findOne()) { Log.i("  已关注，跳过"); return true; }
    // 主页两个「关注」：上方「N 关注」关注数（窄）与红色「+关注」按钮（约 80% 屏宽），选宽度最大者
    var cands = new UiSelector().textContains("关注").find();
    var best = null;
    var W = Device.width;
    for (var i = 0; i < cands.length; i++) {
      var b = cands[i].bounds();
      if (!b || !isFinite(b.width())) continue;
      if (b.width() > W * 0.5 && (!best || b.width() > best.bounds().width())) best = cands[i];
    }
    if (best) { Human.click(best); return true; }
    var b2 = new UiSelector().desc("关注按钮").findOne();
    if (b2 && b2.exists()) { Human.click(b2); return true; }
    return clickByDescOrText(["关注", "回关"]);
  } catch (e) { Log.e("  关注异常：" + e); return false; }
}

/* OCR 定位并点击（兼容返回对象用 width() 方法或 width 属性两种形态） */
function ocrClick(text) {
  var pos = Images.findTextPosition(Images.capture(), text);
  if (!pos || !pos.length) return false;
  var r = pos[0];
  var w = (typeof r.width === "function") ? r.width() : (r.width || 40);
  var h = (typeof r.height === "function") ? r.height() : (r.height || 40);
  Gesture.click(r.left + w * (0.2 + 0.6 * Math.random()), r.top + h * (0.2 + 0.6 * Math.random()));
  return true;
}

/* 蓝V卡片邀约（照原版 User.js privateMsgCard：更多面板→经营工具→高级在线预约→预览→发送） */
function sendCard() {
  if (!clickByDescOrText(["发私信", "私信", "发消息"])) return false;
  System.sleep(rand(800, 1200));
  clickByDescOrText(["更多面板", "更多"]);
  System.sleep(rand(1200, 1500));
  if (!clickByDescOrText(["经营工具"])) { Gesture.back(); return false; }
  System.sleep(rand(4000, 6000));
  if (!clickByDescOrText(["高级在线预约"]) && !ocrClick("高级在线预约")) {
    Log.e("找不到「高级在线预约」（需真机 OCR 或检查蓝V卡片）"); Gesture.back(); return false;
  }
  System.sleep(rand(3000, 5000));
  if (!clickByDescOrText(["预览"]) && !ocrClick("预览")) {
    Log.e("找不到「预览」"); Gesture.back(); return false;
  }
  System.sleep(rand(3000, 5000));
  var ok = clickByDescOrText(["发送"]) || ocrClick("发送");
  Gesture.back();
  return ok;
}

function run(platform, params, hooks) {
  params = params || {};
  hooks = hooks || {};
  var speech = hooks.speech || [];
  var report = hooks.report || function () {};
  var lead = hooks.lead || null;

  var accounts = toStrArray(params.uidAccounts);
  var interval = Math.max(2, num(params.uidInterval, 5));
  // uidOps：checkboxGroup 下标数组 [0=关注, 1=私信]；未传默认 关注+私信
  var ops = Array.isArray(params.uidOps) ? params.uidOps.map(function (x) { return String(x); }) : ["0", "1"];
  var card = !!params.card;   // UID邀约：蓝V卡片模式
  var scheme = UID_SCHEME[platform.key] || UID_SCHEME.dy;

  var privates = speech.filter(function (s) { return s.type === 1; });
  var pick = function (list) { return list.length ? list[Math.floor(Math.random() * list.length)].content : ""; };

  // AI 话术（type 0=私信）
  var ai = !!params.ai;
  var genText = function (type, material) {
    if (!ai) return pick(privates);
    try {
      var r = Protocol.generateAI(type, material, platform.key);
      if (r && r.code === 0 && r.data && r.data.text) return r.data.text;
    } catch (e) { Log.e("AI 话术生成失败，回退写死话术：" + e); }
    return pick(privates);
  };

  if (!accounts.length) { Log.e("UID 列表为空，退出 UID 私信任务"); return; }
  ensureAccessibility();
  App.launch(platform.pkg);

  var stats = { privateMsg: 0, focus: 0, viewUser: 0, lastReportAt: Date.now() };
  var restAt = randInt(8, 15);   // 防检测：每 8~15 个账号随机长休息一次
  var done = 0;

  for (var i = 0; i < accounts.length; i++) {
    var uid = accounts[i];
    done++;

    // 防检测：每随机 N 个账号后随机长休息一次
    if (done >= restAt) {
      Human.rest(30, 90);
      done = 0;
      restAt = randInt(8, 15);
    }

    Log.i("UID 私信 [" + (i + 1) + "/" + accounts.length + "]：" + uid);
    // 方案A：uid 是「抖音号」（非 sec_uid），用「搜索→切用户tab→进主页」替代 deep link。
    // 原版 deep link snssdk1128://user/profile/<uid> 需要真实 sec_uid（如 MS4wLjAB...），
    // 传抖音号会回退到自己的主页导致后续关注/私信全落空（真机实测）。
    var entered = false;
    try {
      entered = CommentTask.searchUser(CommentTask.PLATFORMS[platform.key] || CommentTask.PLATFORMS.dy, uid);
    } catch (e) { Log.e("  搜索进主页异常：" + e); }
    if (!entered) { Log.e("  进主页失败：" + uid); Gesture.back(); System.sleep(rand(500, 1000)); continue; }
    System.sleep(rand(1500, 2500));   // 等主页加载
    stats.viewUser++;

    if (card) {
      if (sendCard()) stats.privateMsg++;
      System.sleep(rand(500, 1500));
    } else {
      if (ops.indexOf("1") >= 0) {
        var msg = genText(0, uid);
        if (doPrivateMsg(msg)) stats.privateMsg++;
        System.sleep(rand(500, 1500));
      }
      if (ops.indexOf("0") >= 0) {
        if (doFocus()) stats.focus++;
      }
    }

    // 采集回传（UID 私信的直接目标用户）
    if (lead) lead({ platform: platform.key, uid: uid, nickname: "", content: "", source: card ? "UID邀约" : "UID私信" });

    // 原版间隔：second/2 + second/2*random
    var s = interval / 2 + (interval / 2) * Math.random();
    Log.i("休眠 " + Math.round(s) + " 秒");
    System.sleep(Math.round(s * 1000));
    Gesture.back();
    System.sleep(rand(500, 2000));

    if (Date.now() - stats.lastReportAt > 30000) {
      report({ privateMsg: stats.privateMsg, focus: stats.focus, viewUser: stats.viewUser });
      stats.lastReportAt = Date.now();
    }
  }

  report({ privateMsg: stats.privateMsg, focus: stats.focus, viewUser: stats.viewUser });
  Log.i("UID 私信任务完成，共处理 " + accounts.length + " 个账号");
}

module.exports = { run: run, UID_SCHEME: UID_SCHEME, sendCard: sendCard, ocrClick: ocrClick };
