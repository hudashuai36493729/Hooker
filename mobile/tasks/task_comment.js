/* =========================================================================
 * 多平台 · 评论区截流（照原版 task_dy/xhs/ks/wx_toker_comment.js）
 *
 * 统一流程（四平台同构）：
 *   刷视频 → 开评论区 → 读评论 → 按关键词过滤 → 跳过「作者」/非视频号 →
 *   点赞评论 → 进评论者主页 → 私密/封禁跳过 → 有作品：点赞+评论视频 /
 *   无作品：关注+私信 → 采集目标用户（昵称/评论内容）回传后端「采集」页。
 *
 * ★ 每平台选择器集中放在 PLATFORMS 配置对象里，真机校准时只改对应平台块。
 *   微信(视频号)资源 id 是混淆名（随微信版本变），务必先用
 *   mobile/tools/calibrate.js 抓取后回填。
 * ========================================================================= */
"use strict";
require("../lib/engine.js");
var Protocol = require("../lib/protocol.js");

function rand(min, max) { return min + Math.random() * (max - min); }
function randInt(min, max) { return Math.floor(min + Math.random() * (max - min + 1)); }

/* =========================================================================
 * 四平台选择器配置（真机校准改这里）
 * 每个平台提供：
 *   pkg             包名
 *   commentTag()    评论区入口按钮选择器
 *   readComments()  读当前屏评论 → [{ nickname, content, likeTag, enterTag }]
 *   hasVideos()     该用户主页是否有作品/视频
 *   nextVideo()     下一条视频
 *   commentInput()  聚焦「评论视频」输入框并返回 EditText（失败返回 null）
 *   dmEnter()       进入「私信」页（点菜单/发私信，返回是否成功）
 *   dmInput()       私信输入框（返回 EditText，失败 null）
 *   sendBtn[]       发送按钮（desc/text 兜底）
 *   focusBtn[]      关注按钮
 *   likeVideoBtn[]  点赞视频按钮
 *   commentVideoBtn[] 评论视频按钮
 * ========================================================================= */
var PLATFORMS = {
  /* ---------------- 抖音 ---------------- */
  dy: {
    pkg: "com.ss.android.ugc.aweme",
    commentTag: function () { return new UiSelector().descContains("评论"); },
    uidSelector: function () { return new UiSelector().textContains("抖音号"); },
    readComments: function () {
      // 多路兜底：优先 idContains("fpa")（评论容器 resource-id，最精准），
      // 兜底 className(FrameLayout)+descContains("回复")，再兜底 descContains("回复")。
      var items = new UiSelector().idContains("fpa").find();
      if (!items || items.length === 0) {
        items = new UiSelector().className("android.widget.FrameLayout").descContains("回复").find();
      }
      if (!items || items.length === 0) {
        items = new UiSelector().descContains("回复").find();
      }
      var w = Device.width, out = [], seen = {};
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        try {
          var b = it.bounds();
          if (!b || (b.right - b.left) < w * 0.85) continue;
          var nick = it.findOne(new UiSelector().idContains("title"));
          if (!nick) continue;
          var nn = nick.text();
          if (!nn || seen[nn]) continue;   // 昵称去重，避免多层祖先容器重复命中
          seen[nn] = true;
          var cont = it.findOne(new UiSelector().idContains("content"));
          var like = it.findOne(new UiSelector().descContains("赞"));
          var avatar = it.findOne(new UiSelector().idContains("avatar"));
          if (it.findOne(new UiSelector().text("作者"))) continue;   // 跳过作者自己的评论
          out.push({ nickname: nn, content: cont ? cont.text() : "",
                     likeTag: like ? like.parent() : null, enterTag: avatar,
                     replyTag: it.findOne(new UiSelector().text("回复")) });
        } catch (e) {}
      }
      return out;
    },
    hasVideos: function () { return !!new UiSelector().descContains("作品").findOne(); },
    nextVideo: function () { Human.swipeUp(); },
    commentInput: function () { return new UiSelector().className("android.widget.EditText").isEditable(true).findOne(); },
    dmEnter: function () {
      // 真机实测：主页右侧「发私信」按钮(desc="私信")会被顶部固定导航栏的「搜索框」覆盖，
      // 点它会误入搜索页。可靠入口是顶部栏左侧的「私信」图标（desc="私信"，centerX<0.5W 且 centerY<0.1H）。
      var els = new UiSelector().desc("私信").find();
      for (var i = 0; i < els.length; i++) {
        var b = els[i].bounds();
        if (b && b.centerX() < Device.width * 0.5 && b.centerY() < Device.height * 0.1) {
          Human.click(els[i]); return true;
        }
      }
      return clickByDescOrText(["发私信", "私信"]);
    },
    dmInput: function () { return new UiSelector().className("android.widget.EditText").isEditable(true).findOne(); },
    sendBtn: ["发送"],
    focusBtn: ["关注", "回关"],
    likeVideoBtn: ["点赞", "赞"],
    commentVideoBtn: ["评论"],
    searchBox: function () { return new UiSelector().className("android.widget.EditText").isEditable(true).findOne(); },
    searchBtn: ["搜索"],
    userTab: function () { return new UiSelector().idContains("text1").className("android.widget.Button").text("用户").findOne(); },
    enterFirstUser: function (kw) {
      var homeCheck = function () {
        // 主页特征：「获赞」字样。单个查询即可，避免多个 findOne 叠加超时（之前 3 个查询卡了 20 多秒）
        return !!new UiSelector().textContains("获赞").findOne();
      };
      var W = Device.width, H = Device.height;
      var cands = [];
      // 优先用第一个「关注按钮」锚定用户卡片（真机 dump：用户 tab 下每张卡片有 desc="关注按钮"，
      // 头像/昵称/抖音号都不在 text/desc 节点里），点其左侧头像区。
      var btn = new UiSelector().desc("关注按钮").findOne();
      if (btn) {
        var b = btn.bounds();
        if (b && isFinite(b.centerY())) {
          var cy = Math.round(b.centerY());
          cands.push({ x: Math.round(W * 0.08), y: cy, tag: "关注按钮左侧头像" });
          cands.push({ x: Math.round(W * 0.13), y: cy, tag: "头像右侧" });
          cands.push({ x: Math.round(W * 0.25), y: cy, tag: "抖音号区" });
        }
      }
      // 兜底候选（无关注按钮时按比例）
      cands.push({ x: Math.round(W * 0.25), y: Math.round(H * 0.216), tag: "抖音号区(比例)" });
      cands.push({ x: Math.round(W * 0.08), y: Math.round(H * 0.185), tag: "头像(比例)" });
      for (var i = 0; i < cands.length; i++) {
        var c = cands[i];
        Log.i("  尝试点「" + c.tag + "」 @" + c.x + "," + c.y);
        click(c.x, c.y);
        System.sleep(1600);
        if (homeCheck()) { Log.i("  ✓ 已进入主页（" + c.tag + " 命中）"); return true; }
      }
      Log.e("  ✗ 多个候选点都没进主页（布局和预期不一致，请发当前界面截图给我）");
      return false;
    },
    openFirstVideo: function () {
      var W = Device.width, H = Device.height;
      // 不要点「作品 N」标题（点了会弹「最新/最热」菜单，菜单关闭后页面位移，导致后续点击失效）
      // 只读它的坐标，点它下方第一个封面（跳过中间的「合集」卡片）
      var tab = new UiSelector().textContains("作品").findOne();
      if (tab && tab.exists()) {
        var b = tab.bounds();
        if (b && isFinite(b.bottom) && b.width() > 0) {
          var x = Math.round(W * 0.16);
          var y = Math.round(b.bottom + H * 0.10);
          if (y > H * 0.85) y = Math.round(H * 0.70);
          Log.i("  打开作品：「作品」下方第一个封面 @" + x + "," + y);
          click(x, y);
          return true;
        }
      }
      // 兜底：作品网格第一行
      var fx = Math.round(W * 0.16), fy = Math.round(H * 0.48);
      Log.i("  打开作品：坐标兜底 @" + fx + "," + fy);
      click(fx, fy);
      return true;
    },
  },

  /* ---------------- 小红书 ---------------- */
  xhs: {
    pkg: "com.xingin.xhs",
    commentTag: function () { return new UiSelector().className("android.widget.Button").descContains("评论"); },
    uidSelector: function () { return new UiSelector().textContains("小红书号"); },
    readComments: function () {
      var items = new UiSelector().className("android.widget.LinearLayout").find();
      var out = [];
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        try {
          var p = it.parent();
          if (!p || p.className() !== "androidx.recyclerview.widget.RecyclerView") continue;
          var b = it.bounds();
          if (!b || b.left > 10) continue;
          var childs = it.find(new UiSelector().className("android.widget.TextView"));
          if (childs.length < 3) continue;
          var nickname = childs[0].text();
          var content = childs[1].text();
          if (!nickname || content === "作者") continue;   // 跳过作者
          var likeTag = childs.length > 3 ? childs[3].parent() : null;
          out.push({ nickname: nickname, content: content, likeTag: likeTag, enterTag: childs[0],
                     replyTag: it.findOne(new UiSelector().text("回复")) });
        } catch (e) {}
      }
      return out;
    },
    hasVideos: function () { return !!new UiSelector().className("android.widget.FrameLayout").descMatches("^(视频|笔记)").findOne(); },
    nextVideo: function () { Human.swipeUp(); },
    commentInput: function () {
      if (!clickByDescOrText(["说点什么", "评论框"])) return null;
      System.sleep(600);
      return new UiSelector().className("android.widget.EditText").findOne();
    },
    dmEnter: function () { return clickByDescOrText(["发私信", "发消息", "私信"]); },
    dmInput: function () { return new UiSelector().className("android.widget.EditText").findOne(); },
    sendBtn: ["发送"],
    focusBtn: ["关注"],
    likeVideoBtn: ["点赞", "赞"],
    commentVideoBtn: ["评论"],
    searchBox: function () { return new UiSelector().className("android.widget.EditText").isEditable(true).findOne(); },
    searchBtn: ["搜索"],
    userTab: function () {
      return new UiSelector().className("android.widget.TextView").text("用户").findOne() ||
             new UiSelector().className("android.widget.TextView").text("账号").findOne();
    },
    enterFirstUser: function (kw) {
      var list = new UiSelector().className("android.widget.TextView").textContains(kw).find();
      for (var i = 0; i < list.length; i++) {
        if (list[i].text() !== kw) { Human.click(list[i]); return true; }
      }
      return false;
    },
    openFirstVideo: function () {
      var c = new UiSelector().className("android.widget.FrameLayout").descMatches("^(视频|笔记)").findOne();
      if (!c) return false;
      Human.click(c);
      return true;
    },
  },

  /* ---------------- 快手 ---------------- */
  ks: {
    pkg: "com.smile.gifmaker",
    commentTag: function () { return new UiSelector().descContains("评论"); },
    uidSelector: function () { return new UiSelector().textContains("快手号"); },
    readComments: function () {
      var items = new UiSelector().idContains("comment_frame").find();
      var out = [];
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        try {
          var b = it.bounds();
          if (!b || b.left > 10 || b.bottom >= Device.height) continue;
          var avatar = it.findOne(new UiSelector().idContains("avatar").desc("头像"));
          var nick = it.findOne(new UiSelector().idContains("name"));
          var cont = it.findOne(new UiSelector().idContains("comment"));
          var like = it.findOne(new UiSelector().descContains("点赞"));
          var author = it.findOne(new UiSelector().text("作者"));
          if (!nick || !cont || author) continue;   // 跳过作者
          out.push({ nickname: nick.text(), content: cont.text(), likeTag: like, enterTag: avatar,
                     replyTag: it.findOne(new UiSelector().text("回复")) });
        } catch (e) {}
      }
      return out;
    },
    hasVideos: function () {
      var t = new UiSelector().idContains("tab_text").textContains("作品").findOne();
      if (!t) return false;
      var m = String(t.text() || "").match(/(\d+)/);
      return m ? parseInt(m[1], 10) > 0 : true;
    },
    nextVideo: function () {
      var vp = new UiSelector().className("androidx.viewpager.widget.ViewPager").findOne() ||
               new UiSelector().className("androidx.viewpager2.widget.ViewPager2").findOne();
      if (vp) { vp.scrollForward(); System.sleep(rand(800, 1400)); return; }
      Human.swipeUp();
    },
    commentInput: function () {
      var holder = new UiSelector().idContains("editor_holder_text").findOne();
      if (holder) { Human.click(holder); System.sleep(600); }
      return new UiSelector().className("android.widget.EditText").isEditable(true).findOne();
    },
    dmEnter: function () {
      var more = new UiSelector().idContains("more_btn").findOne();
      if (more) { Human.click(more); System.sleep(700); }
      return clickByDescOrText(["发私信"]);
    },
    dmInput: function () { return new UiSelector().className("android.widget.EditText").isEditable(true).findOne(); },
    sendBtn: ["发送"],
    focusBtn: ["关注"],
    likeVideoBtn: ["点赞", "赞"],
    commentVideoBtn: ["评论"],
    searchBox: function () { return new UiSelector().className("android.widget.EditText").isEditable(true).findOne(); },
    searchBtn: ["搜索"],
    userTab: function () { return null; },
    enterFirstUser: function (kw) {
      var t = new UiSelector().idContains("container").findOne();
      if (!t) return false;
      Human.click(t);
      return true;
    },
    openFirstVideo: function () {
      var t = new UiSelector().idContains("tab_text").textContains("作品").findOne();
      if (t) { Human.click(t); System.sleep(rand(1200, 2000)); }
      var c = new UiSelector().idContains("video_item").findOne() || new UiSelector().idContains("cover").findOne();
      if (c) { Human.click(c); return true; }
      return false;
    },
  },

  /* ---------------- 视频号（微信，id 混淆需真机校准） ---------------- */
  wx: {
    pkg: "com.tencent.mm",
    commentTag: function () { return new UiSelector().idContains("c79"); },
    uidSelector: function () { return new UiSelector().textContains("微信号"); },
    readComments: function () {
      var items = new UiSelector().idContains("dz_").find();
      var out = [];
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        try {
          var b = it.bounds();
          if (!b || b.left > 10 || b.bottom >= Device.height) continue;
          var head = it.findOne(new UiSelector().idContains("a_4").desc("头像"));
          var nick = it.findOne(new UiSelector().idContains("kbf"));
          var cont = it.findOne(new UiSelector().idContains("c1_"));
          var like = it.findOne(new UiSelector().idContains("iht"));
          if (!head || !nick || !cont) continue;
          // 非视频号作者（无「视频号」logo）进不了主页，跳过
          var isChannel = !!it.findOne(new UiSelector().className("android.widget.ImageView").descContains("logo"));
          if (!isChannel) continue;
          out.push({ nickname: nick.text(), content: cont.text(), likeTag: like, enterTag: head,
                     replyTag: it.findOne(new UiSelector().text("回复")) });
        } catch (e) {}
      }
      return out;
    },
    hasVideos: function () { return !!new UiSelector().idContains("l9e").findOne(); },
    nextVideo: function () { Human.swipeUp(); },
    commentInput: function () {
      var input = new UiSelector().idContains("c6v").findOne();
      if (input) { Human.click(input); System.sleep(600); }
      return new UiSelector().className("android.widget.EditText").findOne();
    },
    dmEnter: function () {
      var e = new UiSelector().idContains("mld").descContains("私信").findOne();
      if (!e) return false;
      Human.click(e);
      System.sleep(800);
      return true;
    },
    dmInput: function () { return new UiSelector().idContains("bkk").findOne() || new UiSelector().className("android.widget.EditText").findOne(); },
    sendBtn: ["发送"],
    focusBtn: ["关注", "回关"],
    likeVideoBtn: ["点赞", "赞"],
    commentVideoBtn: ["评论"],
    searchBox: function () { return new UiSelector().className("android.widget.EditText").isEditable(true).findOne(); },
    searchBtn: ["搜索"],
    userTab: function () {
      var list = new UiSelector().textContains("账号").find();
      for (var i = 0; i < list.length; i++) {
        var t = list[i].text() || "";
        if (t.indexOf("账号") === 0) return list[i];
      }
      return null;
    },
    enterFirstUser: function (kw) {
      var t = new UiSelector().className("android.view.View").textContains(kw).findOne();
      if (!t) return false;
      Human.click(t);
      return true;
    },
    openFirstVideo: function () {
      var c = new UiSelector().idContains("l9e").findOne();
      if (!c) return false;
      Human.click(c);
      return true;
    },
  },
};

/* ---------- 通用动作（P = 平台配置） ---------- */
function typeAndSend(box, txt, sendBtnArr) {
  if (!box) return false;
  Human.click(box);
  System.sleep(rand(300, 600));
  box.setText(txt);
  System.sleep(rand(200, 500));
  return clickByDescOrText(sendBtnArr);
}
function backHome() { Gesture.back(); System.sleep(rand(700, 1100)); }

function openComment(P) {
  var tag = P.commentTag().findOne();
  if (!tag) { Log.i("  openComment：✗ 找不到评论按钮"); return false; }
  Log.i("  openComment：✓ 点评论按钮");
  Human.click(tag);
  // 等评论容器加载完成（评论多的视频渲染慢，最多重试 3 次）
  for (var i = 0; i < 3; i++) {
    System.sleep(1500);
    if (new UiSelector().idContains("fpa").findOne() || new UiSelector().descContains("回复").findOne()) break;
  }
  System.sleep(rand(800, 1500));
  return true;
}
function swipeCommentUp() {
  Human.swipeUp({ fromMin: 0.72, fromMax: 0.78, toMin: 0.42, toMax: 0.48, durMin: 250, durMax: 400 });
  System.sleep(rand(600, 1000));
}
function intoUserPage(comment) {
  if (!comment.enterTag) return false;
  Human.click(comment.enterTag);
  System.sleep(rand(1500, 2500));
  return true;
}
function isPrivate() {
  try {
    if (new UiSelector().text("私密账号").findOne()) return true;
    if (new UiSelector().textContains("私密").findOne()) return true;
    if (new UiSelector().textContains("封禁").findOne()) return true;
    if (new UiSelector().textContains("注销").findOne()) return true;
  } catch (e) { /* 页面刷新时控件查询可能抛异常，按非私密处理 */ }
  return false;
}
/* 从主页 ID 文案里提取 UID（如「抖音号：abc123」→ abc123） */
function extractID(text) {
  if (!text) return "";
  var m = text.match(/号\s*[：:]\s*(.+)/);
  if (m) return m[1].trim();
  m = text.match(/ID\s*[：:]\s*(.+)/i);
  if (m) return m[1].trim();
  return text.replace(/^(抖音号|小红书号|快手号|微信号|ID|id)\s*[：:]?\s*/, "").trim();
}
function getUID(P) {
  if (!P.uidSelector) return "";
  var el = null;
  try { el = P.uidSelector().findOne(); } catch (e) { return ""; }
  if (!el) return "";
  return extractID(el.text());
}
function doFocus(P) {
  Log.i("  关注客户…");
  var ok = false;
  try {
    // 已关注则跳过（真机 text 是「PLACEHOLDER1已关注PLACEHOLDER2」，textContains("已关注") 可命中；
    // 若不跳过，doFocus 兜底会点到「已关注」按钮导致取关）
    if (new UiSelector().textContains("已关注").findOne()) { Log.i("  已关注，跳过"); return true; }
    // 抖音主页有两个「关注」：上方「25 关注」（关注数，点它会进客户关注的列表）和下方红色「+关注」按钮。
    // 红按钮宽度大（约屏宽 80%），关注数很窄。按「宽度最大的含关注文字」选，避免点错。
    var cands = new UiSelector().textContains("关注").find();
    var best = null;
    var W = Device.width;
    for (var i = 0; i < cands.length; i++) {
      var b = cands[i].bounds();
      if (!b || !isFinite(b.width())) continue;
      if (b.width() > W * 0.5 && (!best || b.width() > best.bounds().width())) best = cands[i];
    }
    if (best) {
      Log.i("  点「+关注」按钮 @" + Math.round(best.bounds().centerX()) + "," + Math.round(best.bounds().centerY()));
      Human.click(best); ok = true;
    } else {
      // 兜底：desc「关注按钮」或老逻辑
      var b2 = new UiSelector().desc("关注按钮").findOne();
      if (b2 && b2.exists()) { Human.click(b2); ok = true; }
      else ok = clickByDescOrText(P.focusBtn);
    }
  } catch (e) { Log.e("  关注异常：" + e); }
  Log.i("  关注结果：" + ok);
  return ok;
}
function doPrivateMsg(P, speech) {
  Log.i("  私信客户…");
  try {
    if (!P.dmEnter()) { Log.i("  ✗ 找不到「更多/发私信」入口"); return false; }
    System.sleep(rand(700, 1000));
    var box = P.dmInput();
    if (!box) { Log.i("  ✗ 找不到私信输入框"); backHome(); return false; }
    var ok = typeAndSend(box, speech, P.sendBtn);
    Log.i("  私信结果：" + ok);
    backHome();
    return ok;
  } catch (e) {
    Log.e("  私信异常：" + e);
    backHome();
    return false;
  }
}
function doLikeVideo(P) { return clickByDescOrText(P.likeVideoBtn); }
function doCommentVideo(P, speech) {
  if (!clickByDescOrText(P.commentVideoBtn)) return false;
  System.sleep(rand(700, 1000));
  var box = P.commentInput();
  if (!box) { Gesture.back(); return false; }
  return typeAndSend(box, speech, P.sendBtn);
}
function hitKeyword(text, keywords) {
  if (!text) return false;
  for (var i = 0; i < keywords.length; i++) {
    if (text.indexOf(keywords[i]) >= 0) return true;
  }
  return false;
}
// 回复某条评论（照原版 backMsg：点评论的「回复」→ 输入框 setText → 点发送）
function backMsg(comment, msg) {
  if (!comment || !comment.replyTag) return false;
  Human.click(comment.replyTag);
  System.sleep(rand(1800, 2800));
  var box = new UiSelector().className("android.widget.EditText").isEditable(true).findOne();
  if (!box) { Gesture.back(); return false; }
  return typeAndSend(box, msg, ["发送"]);
}

/* ---------- 指定账号：搜索 → 进主页 ---------- */
function openSearchPage() {
  // 点搜索入口（各平台图标 desc/text 差异大，真机校准这里）
  clickByDescOrText(["搜索", "搜索栏", "search"]);
  System.sleep(rand(1000, 1800));
}
function searchUser(P, keyword) {
  Log.i("▶ 评论区截流：搜索账号「" + keyword + "」");
  openSearchPage();
  var box = P.searchBox();
  if (!box || !box.exists()) { Log.i("✗ 找不到搜索框"); return false; }
  Log.i("  ① 已找到搜索框");
  Human.click(box);
  System.sleep(rand(500, 900));
  try { box.setText(keyword); } catch (e) { Log.i("✗ 输入失败：" + e); return false; }
  System.sleep(rand(700, 1200));
  Log.i("  ② 已输入关键词");
  if (!clickByDescOrText(P.searchBtn)) { Log.i("✗ 点不到搜索按钮"); return false; }
  Log.i("  ③ 已点搜索，等结果");
  System.sleep(rand(2500, 4000));
  // 切到「用户」tab——搜抖音号/用户时「综合」tab 可能「搜索结果为空」，用户 tab 才有用户卡片
  var ut = P.userTab();
  if (ut && ut.exists()) { Human.click(ut); System.sleep(rand(1500, 2500)); Log.i("  ④ 已切「用户」tab"); }
  else { Log.i("  ④ 未找到「用户」tab，按综合页处理"); }
  var ok = P.enterFirstUser(keyword);
  Log.i("  ⑤ 进用户结果：" + ok);
  return ok;
}

/* ---------- 主运行 ----------
 * run(platform, params, hooks)
 *   platform: { key, name, pkg }
 *   params:   { keyword, targetAccount, likeComment, likeVideo, commentVideo, focus, dm, ai }
 *   hooks:    { speech:[{type,content}], report:fn(counters), lead:fn(lead) }
 * ========================================================================= */
function run(platform, params, hooks) {
  params = params || {};
  hooks = hooks || {};
  var speech = hooks.speech || [];
  var report = hooks.report || function () {};
  var lead = hooks.lead || null;

  var P = PLATFORMS[platform.key] || PLATFORMS.dy;
  ensureAccessibility();
  App.launch(P.pkg || platform.pkg);

  var comments = speech.filter(function (s) { return s.type === 0; });
  var privates = speech.filter(function (s) { return s.type === 1; });
  var pick = function (list) { return list.length ? list[Math.floor(Math.random() * list.length)].content : ""; };

  // AI 话术（后端已配 Key 且开启时启用；生成失败回退写死话术）
  var ai = !!params.ai;
  var genText = function (type, material) {
    if (!ai) return type === 0 ? pick(privates) : pick(comments);
    try {
      var r = Protocol.generateAI(type, material, platform.key);
      if (r && r.code === 0 && r.data && r.data.text) return r.data.text;
    } catch (e) { Log.e("AI 话术生成失败，回退写死话术：" + e); }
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

  // 指定账号模式：搜索账号 → 进主页 → 点第一个作品 → 遍历其视频（videoCount 个）
  var targetMode = !!params.targetAccount;
  var videoLimit = parseInt(params.videoCount, 10) || 0;
  var operatedVideo = 0;
  if (targetMode) {
    Log.i("指定账号模式：搜索「" + params.targetAccount + "」");
    if (!searchUser(P, params.targetAccount)) {
      Log.i("✗ 未能进入账号「" + params.targetAccount + "」主页，本次任务结束");
      return;
    }
    if (!P.openFirstVideo()) {
      Log.i("✗ 未能打开「" + params.targetAccount + "」的作品，本次任务结束");
      return;
    }
    if (!videoLimit) videoLimit = 3;   // 指定账号默认遍历 3 个作品
    Log.i("✅ 已进入「" + params.targetAccount + "」作品，将操作 " + videoLimit + " 个视频");
  }

  var stats = { viewTargetVideo: 0, zan: 0, comment: 0, zanComment: 0, focus: 0, privateMsg: 0, viewUser: 0, lastReportAt: Date.now() };
  var seen = {};   // 本会话已处理昵称去重
  var totalHandled = 0;
  var restAt = randInt(15, 25);   // 防检测：每处理 15~25 条评论后随机长休息一次

  while (true) {
    System.sleep(rand(2500, 5000));
    stats.viewTargetVideo++;

    if (!openComment(P)) { P.nextVideo(); continue; }

    var handled = 0;
    for (var page = 0; page < 5; page++) {   // 单视频最多翻 5 页评论
      var list = P.readComments();
      Log.i("  readComments：第" + (page + 1) + "页读到 " + list.length + " 条评论");
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (!c.nickname || seen[c.nickname]) continue;
        if (keywords.length && !hitKeyword(c.content, keywords)) continue;   // 关键词过滤

        seen[c.nickname] = true;

        // 1) 点赞评论
        if (opt.likeComment && c.likeTag) { Human.click(c.likeTag); stats.zanComment++; System.sleep(rand(300, 700)); }

        // 2) 进主页
        if (!intoUserPage(c)) { backHome(); continue; }
        stats.viewUser++;
        System.sleep(rand(800, 1500));

        if (isPrivate()) { backHome(); continue; }

        // 读取主页 UID（抖音号/小红书号/快手号/微信号）
        var uid = getUID(P);

        // 3) 关注 + 私信（不在主页找点赞/评论按钮——那俩按钮只在视频页，主页找必然超时卡住）
        if (opt.focus && doFocus(P)) stats.focus++;
        if (opt.dm && (ai || privates.length) && doPrivateMsg(P, genText(0, c.nickname))) stats.privateMsg++;

        // 4) 采集目标用户，回传后端
        if (lead) lead({ platform: platform.key, uid: uid, nickname: c.nickname, content: c.content, source: "评论区截流" });

        backHome();   // 回到视频/评论
        System.sleep(rand(600, 1000));
        handled++;
        if (handled >= 20) break;   // 单视频处理上限，防失控
      }
      if (handled >= 20) break;
      swipeCommentUp();
    }

    // 防检测：累计处理条数，达到阈值随机长休息一次（模拟人疲劳）
    if (handled > 0) {
      totalHandled += handled;
      if (totalHandled >= restAt) {
        Human.rest(30, 120);
        totalHandled = 0;
        restAt = randInt(15, 25);
      }
    }

    Gesture.back();   // 关闭评论区，回到视频
    System.sleep(rand(800, 1200));

    // 周期性回传统计
    if (Date.now() - stats.lastReportAt > 30000) {
      if (report) report({
        viewTargetVideo: stats.viewTargetVideo, zan: stats.zan, comment: stats.comment,
        zanComment: stats.zanComment, focus: stats.focus, privateMsg: stats.privateMsg, viewUser: stats.viewUser,
      });
      stats.lastReportAt = Date.now();
    }

    // 指定账号模式：达到视频数上限则结束本账号
    if (targetMode) {
      operatedVideo++;
      if (operatedVideo >= videoLimit) {
        Log.i("已完成账号「" + params.targetAccount + "」的 " + operatedVideo + " 个视频");
        break;
      }
    }

    P.nextVideo();
  }
}

module.exports = {
  run: run, PLATFORMS: PLATFORMS, extractID: extractID,
  // 供 task_video.js 等复用评论截流通用动作
  typeAndSend: typeAndSend, backHome: backHome, openComment: openComment,
  swipeCommentUp: swipeCommentUp, intoUserPage: intoUserPage, isPrivate: isPrivate,
  getUID: getUID, doFocus: doFocus, doPrivateMsg: doPrivateMsg,
  doLikeVideo: doLikeVideo, doCommentVideo: doCommentVideo, hitKeyword: hitKeyword,
  backMsg: backMsg,
  // 供 task_uid.js 等复用「搜索账号进主页」（uid/抖音号 → 搜索 → 切用户tab → 进主页）
  searchUser: searchUser, openSearchPage: openSearchPage,
};
