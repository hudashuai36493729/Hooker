/* =========================================================================
 * 直播间弹幕（照原版 task_dy_live_barrage.js，抖音专用）
 *
 * 进入指定主播的直播间，按概率循环：点屏幕点赞 + 发弹幕（可选带表情）。
 *
 * 参数（backend.js normalizeTaskParams 归一，或从 params._raw 直读）：
 *   liveAccount     —— 直播账号（昵称，或 "#UID" 直达主页）
 *   liveZanRate     —— 点赞频率 %
 *   liveCommentRate —— 弹幕频率 %
 *   liveInterval    —— 操作间隔（秒）
 *   liveComments    —— 弹幕内容（每行一条）
 *   liveEmoji       —— 弹幕带表情
 * ========================================================================= */
"use strict";

require("../lib/engine.js");
var Protocol = require("../lib/protocol.js");

var PKG = "com.ss.android.ugc.aweme";

function rand(min, max) { return min + Math.random() * (max - min); }
function randInt(min, max) { return Math.floor(min + Math.random() * (max - min + 1)); }

// 从搜索结果进直播间（搜索结果里的「直播」卡片）
function intoLiveRoomFromSearch() {
  var tag = new UiSelector().className("android.view.ViewGroup").descContains("直播").findOne();
  if (!tag) { Log.e("搜索不到直播间"); return false; }
  Gesture.click(tag.bounds().left + 100 + 20 * Math.random(), tag.bounds().top + tag.bounds().height() * 0.5);
  System.sleep(rand(7000, 9000));
  return true;
}

// 从主页进直播间（用户头像带「直播中」）
function intoLiveFromProfile() {
  var header = new UiSelector().descContains("用户头像").descContains("直播中").findOne();
  if (!header) { Log.e("用户当前不在直播"); return false; }
  Human.click(header);
  System.sleep(rand(5000, 7000));
  return true;
}

// 进「直播广场」任意直播间（节点3 校准：冷启动→点顶部搜索框→点「搜索」进结果页→「直播」tab→直播广场→点屏进入）
function intoLiveFromSquare() {
  // 冷启动抖音回推荐流首页（避免停在主页/搜索页，顶部 tab 不同）
  try { shell("am force-stop " + PKG, true); System.sleep(1200); } catch (e) {}
  App.launch(PKG);
  System.sleep(rand(3000, 4000));
  // 1. 点顶部搜索框（desc="搜索" 按钮）
  clickByDescOrText(["搜索", "搜索栏", "search"]);
  System.sleep(rand(1500, 2500));
  // 2. 清空搜索框并输入「直播」（脚本 setText 支持中文；adb input text 不行）
  var box = new UiSelector().className("android.widget.EditText").isEditable(true).findOne();
  if (box) {
    try { box.setText(""); } catch (e) {}
    System.sleep(300);
    box.setText("直播");
    System.sleep(rand(800, 1300));
  }
  // 3. 点「搜索」按钮进搜索结果页
  clickByDescOrText(["搜索"]);
  System.sleep(rand(3000, 4500));
  // 4. 点「直播」tab（搜「直播」后结果页顶部必有「直播」tab）
  var liveTab = new UiSelector().text("直播").findOne() || new UiSelector().desc("直播").findOne();
  if (liveTab) { Human.click(liveTab); }
  else { Log.e("找不到「直播」tab"); return false; }
  System.sleep(rand(3000, 5000));
  // 5. 点第一个「直播中」的直播卡片进直播间（卡片 desc 形如「xx的直播间，直播中，观众N人，按钮」）
  var liveCard = new UiSelector().descContains("直播中").findOne();
  if (liveCard) { Human.click(liveCard); }
  else { Gesture.click(Device.width * 0.5, Device.height * 0.42); }
  System.sleep(rand(5000, 7000));
  return true;
}

// 点赞：直播间内点屏幕左中区域 = 点赞（随机位置连点 times 次）
function loopClick(times) {
  try {
    var closeTag = new UiSelector().descContains("关闭").findOne();
    if (closeTag) { Human.click(closeTag); System.sleep(1000); }
  } catch (e) {}
  var left = Device.width * (0.35 + 0.3 * Math.random());
  var top = Device.height / 3 + Device.height / 4 * Math.random();
  for (var i = 0; i < times; i++) {
    Gesture.click(left, top + i);
    System.sleep(200);
  }
  return true;
}

// 发弹幕（可选带表情）
function loopComment(msg, withEmoji) {
  try {
    var clickable = new UiSelector().className("android.widget.EditText").clickable(true).findOne();
    if (clickable) { Human.click(clickable); System.sleep(rand(1500, 2500)); }
    var box = new UiSelector().className("android.widget.EditText").isEditable(true).findOne();
    if (!box) return false;
    box.setText(msg);
    System.sleep(rand(1000, 2000));

    if (withEmoji) {
      var emojiTag = new UiSelector().desc("表情入口").findOne() || new UiSelector().descContains("表情").findOne();
      if (emojiTag) {
        Human.click(emojiTag);
        System.sleep(1000);
        var all = new UiSelector().className("android.widget.FrameLayout").find();
        var emjs = [];
        for (var j = 0; j < all.length; j++) {
          try {
            var d = all[j].desc();
            if (d && d.indexOf("[") === 0 && d.indexOf("]") > 0) emjs.push(all[j]);
          } catch (e) {}
        }
        var count = randInt(1, 3);
        while (count-- > 0 && emjs.length) {
          Human.click(emjs[Math.floor(Math.random() * emjs.length)]);
          System.sleep(rand(500, 1000));
        }
      }
    }

    var send = new UiSelector().desc("发送").findOne() || new UiSelector().text("发送").findOne();
    if (send) { Human.click(send); }
    else { clickByDescOrText(["发送"]); }
    System.sleep(rand(500, 1000));
    return true;
  } catch (e) { Log.e("发弹幕失败：" + e); return false; }
}

// 确保在直播间内：已在则直接用；否则尝试自动进直播广场；再失败提示用户手动进（轮询 60s 检测「小心心」）
function ensureInLiveRoom() {
  if (new UiSelector().desc("小心心").findOne()) { Log.i("已在直播间内"); return true; }
  if (intoLiveFromSquare()) {
    if (new UiSelector().desc("小心心").findOne()) { Log.i("已进入直播间"); return true; }
  }
  Log.i("自动进直播广场失败，请手动进入一个直播间，脚本将自动接管");
  try { toast("请手动进入一个直播间"); } catch (e) {}
  var waited = 0;
  while (waited < 60) {
    if (new UiSelector().desc("小心心").findOne()) { Log.i("检测到直播间，开始点赞+弹幕"); return true; }
    System.sleep(2000);
    waited += 2;
  }
  Log.e("60 秒内未检测到直播间，退出");
  return false;
}

function run(platform, params, hooks) {
  params = params || {};
  hooks = hooks || {};
  var report = hooks.report || function () {};

  var raw = params._raw || {};
  var account = String(params.liveAccount || raw.task_dy_live_barrage_account || "").trim();
  // 账号为空：不指定主播，进「直播广场」任意直播间（节点3 已校准路径）
  function num(v, d) { var n = parseInt(v, 10); return isNaN(n) ? (d || 0) : n; }
  var zanRate = num(params.liveZanRate !== undefined ? params.liveZanRate : raw.task_dy_live_barrage_zan_rate, 0);
  var commentRate = num(params.liveCommentRate !== undefined ? params.liveCommentRate : raw.task_dy_live_barrage_comment_rate, 0);
  var second = num(params.liveInterval !== undefined ? params.liveInterval : raw.task_dy_live_barrage_second, 5);
  var emoji = !!(params.liveEmoji !== undefined ? params.liveEmoji : raw.task_dy_live_barrage_comment_emoji_switch);
  var msgs = String(params.liveComments || raw.task_dy_live_barrage_comments || "六六六\n厉害了").split(/\n/).filter(Boolean);

  ensureAccessibility();
  App.launch(PKG);

  // 进直播间：#UID 直达主页；空账号进直播广场任意直播间（失败则提示手动进）；否则搜索昵称
  if (!account) {
    Log.i("未指定主播，进入「直播广场」任意直播间");
    if (!ensureInLiveRoom()) return;
  } else if (account.charAt(0) === "#") {
    var uid = account.substring(1);
    App.gotoIntent("snssdk1128://user/profile/" + uid);
    System.sleep(rand(5000, 7000));
    if (!intoLiveFromProfile()) return;
  } else {
    clickByDescOrText(["搜索", "搜索栏", "search"]);
    System.sleep(rand(1000, 1800));
    var box = new UiSelector().className("android.widget.EditText").isEditable(true).findOne();
    if (!box) { Log.e("找不到搜索框"); return; }
    box.setText(account);
    System.sleep(rand(800, 1300));
    clickByDescOrText(["搜索"]);
    System.sleep(rand(3500, 5000));
    if (!intoLiveRoomFromSearch()) return;
  }

  var stats = { zan: 0, comment: 0, lastReportAt: Date.now() };
  while (true) {
    if (zanRate > Math.random() * 100) {
      loopClick(randInt(20, 40));
      stats.zan += 20;
    }
    if (commentRate > Math.random() * 100) {
      var msg = msgs[Math.floor(Math.random() * msgs.length)];
      if (loopComment(msg, emoji)) stats.comment++;
    }
    if (Date.now() - stats.lastReportAt > 30000) {
      report({ zan: stats.zan, comment: stats.comment });
      stats.lastReportAt = Date.now();
    }
    System.sleep((second / 2 + second / 2 * Math.random()) * 1000);
  }
}

module.exports = { run: run };
