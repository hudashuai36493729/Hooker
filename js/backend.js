/* =========================================================================
 * 获客引擎 —— 后端客户端 + 「设备」页渲染（打通网页端 → 后端 → 手机端）
 *
 * 依赖 engine.js（Engine.on/emit）与后端 server.js（api/* 接口）。
 * 后端地址：网页由 server.js 托管时走相对路径；直接双击 index.html（file://）时
 * 自动改用 http://127.0.0.1:8080。
 * ========================================================================= */
(function () {
  "use strict";

  var BASE = (location.protocol === "http:" || location.protocol === "https:")
    ? ""
    : "http://127.0.0.1:8080";

  function api(method, path, body) {
    var opts = { method: method };
    if (body) { opts.headers = { "Content-Type": "application/json" }; opts.body = JSON.stringify(body); }
    return fetch(BASE + path, opts).then(function (r) { return r.json(); });
  }

  var Backend = {
    base: BASE,
    overview: function () { return api("GET", "/api/overview"); },
    listCodes: function () { return api("GET", "/api/codes"); },
    createCodes: function (count, days) { return api("POST", "/api/codes", { count: count, durationDays: days }); },
    deleteCode: function (code) { return api("DELETE", "/api/codes?code=" + encodeURIComponent(code)); },
    listDevices: function () { return api("GET", "/api/devices"); },
    deleteDevice: function (id) { return api("DELETE", "/api/devices?deviceId=" + encodeURIComponent(id)); },
    // 任务下发 + 支付宝充值
    saveTask: function (payload) { return api("POST", "/api/tasks", payload); },
    listLeads: function () { return api("GET", "/api/leads"); },
    listOrders: function () { return api("GET", "/api/orders"); },
    getPayToken: function () { return api("POST", "/alipay/getToken", {}); },
    createOrder: function (amount, codeCount, durationDays) { return api("POST", "/alipay/createOrder", { amount: amount, codeCount: codeCount, durationDays: durationDays }); },
    mockPay: function (orderNo) { return api("POST", "/api/orders/mock-pay?orderNo=" + encodeURIComponent(orderNo), {}); },
    // AI 话术（DeepSeek/豆包/智谱）
    getAIConfig: function () { return api("GET", "/api/ai/config"); },
    saveAIConfig: function (cfg) { return api("POST", "/api/ai/config", cfg); },
    generateAI: function (scene, material) { return api("POST", "/api/ai/generate", { scene: scene, material: material }); },
  };

  // 把网页端任务表单收集的参数（参数名带 task 前缀）按后缀归一到手机端能识别的字段
  Backend.normalizeTaskParams = function (values) {
    values = values || {};
    function pick(suffix, excludeSuffix) {
      var keys = Object.keys(values);
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (excludeSuffix && k.slice(-excludeSuffix.length) === excludeSuffix) continue;
        if (k.slice(-suffix.length) === suffix) return values[k];
      }
      return null;
    }
    return {
      watchSeconds: pick("view_video_second"),
      keyword: pick("view_video_keywords") || pick("toker_comment_kw"),   // 推荐流关键词 / 评论区截流关键词
      targetAccount: pick("toker_comment_account"),   // 评论区截流的目标账号
      videoLinks: pick("toker_comment_video"),        // 视频截流的视频链接列表
      videoSearchTitle: pick("toker_live_video_title"),        // 评论截流II 视频搜索关键词
      videoSearchKw: pick("toker_live_video_comment_keyword"), // 评论截流II 评论关键词
      videoSearchZanRate: pick("toker_live_video_zan_comment_rate"),
      videoSearchBackRate: pick("toker_live_video_comment_comment_rate"),
      videoSearchPrivateRate: pick("toker_live_video_private_rate"),
      videoSearchFocusRate: pick("toker_live_video_focus_rate"),
      videoSearchFirstRate: pick("toker_live_video_comment_first_comment_rate"),
      videoSearchInterval: pick("toker_live_video_second"),
      liveAccount: pick("live_barrage_account"),              // 直播间弹幕：直播账号（昵称或 #UID）
      liveZanRate: pick("live_barrage_zan_rate"),             // 直播间弹幕：点赞频率 %
      liveCommentRate: pick("live_barrage_comment_rate"),     // 直播间弹幕：弹幕频率 %
      liveInterval: pick("live_barrage_second"),              // 直播间弹幕：操作间隔（秒）
      liveComments: pick("live_barrage_comments"),            // 直播间弹幕：弹幕内容（每行一条）
      liveEmoji: pick("live_barrage_comment_emoji_switch"),   // 直播间弹幕：弹幕带表情
      uidAccounts: pick("toker_uid_account") || pick("toker_invite_account"),  // UID私信/UID邀约的 UID 列表
      uidInterval: pick("toker_uid_interval") || pick("toker_invite_interval"), // UID 操作平均间隔（秒）
      uidOps: pick("toker_uid_op"),                   // UID 操作（checkboxGroup → [0,1] 关注/私信下标）
      likeRate: pick("zan_rate", "comment_area_zan_rate"),   // 排除「五连赞」
      commentRate: pick("comment_rate"),
      focusRate: pick("focus_rate"),
      privateRate: pick("private_msg_rate"),
      commentAreaZanRate: pick("comment_area_zan_rate"),
      sex: pick("run_sex"),
      minAge: pick("run_min_age"),
      maxAge: pick("run_max_age"),
      hours: pick("run_hour"),
      _raw: values,   // 原样保留全部原始参数，手机端可按需读取
    };
  };

  window.Backend = Backend;

  /* ---------- 工具 ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function fmtDate(ms) {
    if (!ms) return "-";
    var d = new Date(ms);
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function fmtTime(ms) {
    if (!ms) return "-";
    var d = new Date(ms);
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function expireLabel(ms) {
    if (!ms) return "-";
    var diff = ms - Date.now();
    if (diff <= 0) {
      var over = Math.ceil(-diff / 86400000);
      return over === 0 ? "已过期" : "已过期" + over + " 天";
    }
    var days = Math.ceil(diff / 86400000);
    return days === 1 ? "剩 1 天" : "剩" + days + " 天";
  }
  function notify(msg) {
    var t = document.createElement("div");
    t.textContent = msg;
    t.style.cssText = "position:fixed;left:50%;bottom:96px;transform:translateX(-50%);background:rgba(31,41,51,.94);color:#fff;padding:8px 16px;border-radius:20px;font-size:13px;z-index:9999;transition:opacity .3s;box-shadow:0 4px 16px rgba(0,0,0,.18)";
    document.body.appendChild(t);
    setTimeout(function () { t.style.opacity = "0"; setTimeout(function () { t.remove(); }, 320); }, 1300);
  }
  function copyText(text) {
    function done() { notify("已复制 " + text); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text); done(); });
    } else { legacyCopy(text); done(); }
  }
  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }

  /* ---------- 样式（设备页专用，注入一次） ---------- */
  function injectStyle() {
    if (document.getElementById("dev-style")) return;
    var css =
      ".dev-wrap{padding:14px 14px 44px}" +
      ".dev-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}" +
      ".dev-title{font-size:16px;font-weight:700;color:#1f2933}" +
      ".refresh-btn{font-size:12.5px;padding:6px 14px;border:1px solid #e0e3f5;background:#fff;border-radius:8px;cursor:pointer;color:#6366f1;font-weight:600}" +
      ".refresh-btn:active{background:#f0f6fb}" +
      ".dev-status{display:flex;align-items:center;gap:8px;font-size:12.5px;padding:10px 12px;border-radius:10px;margin-bottom:6px}" +
      ".dev-status.ok{background:#e8f6ef;color:#177245}" +
      ".dev-status.err{background:#fdecec;color:#b23b3b}" +
      ".dev-status .dot{width:8px;height:8px;border-radius:50%;background:currentColor;flex:none}" +
      ".dev-status.ok .dot{animation:devpulse 1.6s infinite}" +
      "@keyframes devpulse{0%{box-shadow:0 0 0 0 rgba(23,114,69,.45)}70%{box-shadow:0 0 0 6px rgba(23,114,69,0)}100%{box-shadow:0 0 0 0 rgba(23,114,69,0)}}" +
      ".dev-total{display:flex;align-items:center;gap:6px;font-size:12.5px;color:#4b5563;background:#f6f9fc;border:1px solid #e9eef4;border-radius:10px;padding:8px 12px;margin-bottom:8px}" +
      ".dev-total b{color:#6366f1;font-size:14px}" +
      ".dev-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:6px}" +
      ".dstat{background:#f6f9fc;border:1px solid #e9eef4;border-radius:12px;padding:10px 6px;text-align:center}" +
      ".dstat .ico{font-size:16px;line-height:1}" +
      ".dstat .num{font-size:18px;font-weight:700;color:#6366f1;line-height:1.2;margin-top:4px}" +
      ".dstat .lbl{font-size:11px;color:#7b8794;margin-top:2px}" +
      ".dev-list,.code-list{display:flex;flex-direction:column;gap:8px}" +
      ".dev-item,.code-item{background:#fff;border:1px solid #e9eef4;border-radius:12px;padding:11px 12px}" +
      ".di-top{display:flex;justify-content:space-between;align-items:center;gap:8px}" +
      ".di-top .acts{display:flex;align-items:center;gap:6px;flex:none}" +
      ".di-id{font-size:13px;font-weight:600;color:#1f2933;font-family:ui-monospace,monospace;word-break:break-all}" +
      ".di-meta{font-size:12px;color:#7b8794;margin-top:4px}" +
      ".badge{font-size:11px;padding:2px 8px;border-radius:20px;font-weight:600}" +
      ".badge.on{background:#e8f6ef;color:#177245}" +
      ".badge.off{background:#eef1f5;color:#7b8794}" +
      ".badge.free{background:#eef2ff;color:#6366f1}" +
      ".badge.used{background:#fdf3e7;color:#b7791f}" +
      ".badge.exp{background:#fdecec;color:#b23b3b}" +
      ".code-word{font-size:13px;font-weight:600;color:#1f2933;font-family:ui-monospace,monospace;letter-spacing:.5px}" +
      ".code-toolbar{display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap}" +
      ".code-toolbar input{width:72px;border:1px solid #eef0f3;border-radius:8px;padding:8px 10px;font-size:13px}" +
      ".code-toolbar label{font-size:12.5px;color:#4b5563}" +
      ".mini-btn{font-size:12px;padding:5px 10px;border:1px solid #eef0f3;background:#fff;border-radius:7px;cursor:pointer;color:#6366f1;font-weight:600}" +
      ".mini-btn:active{background:#f0f6fb}" +
      ".mini-btn.danger{color:#b23b3b;border-color:#f0d9d9}" +
      ".dev-empty{text-align:center;color:#9aa5b1;font-size:13px;padding:26px 0;line-height:1.8}" +
      ".pay-options{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}" +
      ".pay-opt{flex:1;min-width:96px;border:1px solid #eef0f3;background:#fff;border-radius:10px;padding:10px 8px;cursor:pointer;font-size:12.5px;color:#4b5563;text-align:center}" +
      ".pay-opt.sel{border-color:#6366f1;background:#eef2ff;color:#6366f1;font-weight:600}" +
      ".pay-create{width:100%;border:none;background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff;border-radius:10px;padding:11px;cursor:pointer;font-size:14px;font-weight:700;margin-bottom:10px}" +
      ".pay-mock{width:100%;border:none;background:#6366f1;color:#fff;border-radius:10px;padding:11px;cursor:pointer;font-size:14px;font-weight:600}" +
      ".pay-order{font-size:12.5px;color:#4b5563;margin-bottom:8px}" +
      ".pay-order b{color:#6366f1;font-family:ui-monospace,monospace}" +
      ".pay-ok{font-size:13px;color:#177245;font-weight:600;margin-bottom:6px}" +
      ".pay-err{font-size:12.5px;color:#b23b3b;margin-bottom:8px}" +
      ".pay-loading{font-size:12.5px;color:#7b8794}" +
      ".pay-codes{font-family:ui-monospace,monospace;font-size:12.5px;color:#1f2933;background:#f6f9fc;border:1px solid #e9eef4;border-radius:8px;padding:8px 10px;margin-top:4px;line-height:1.7;word-break:break-all}";
    var s = document.createElement("style");
    s.id = "dev-style";
    s.textContent = css;
    document.head.appendChild(s);
  }

  var STAT_LABELS = [
    ["viewVideo", "👁", "浏览视频"], ["viewTargetVideo", "🎯", "目标视频"],
    ["zan", "❤️", "点赞"], ["comment", "💬", "评论"],
    ["zanComment", "👍", "赞评论"], ["privateMsg", "✉️", "私信"],
    ["focus", "➕", "关注"], ["viewUser", "👤", "访问用户"],
  ];

  function groupTitle(text) {
    var g = document.createElement("div");
    g.className = "group-title";
    g.textContent = text;
    return g;
  }

  /* ---------- 渲染设备页（只搭一次骨架，数据由 loadData 填充）---------- */
  function renderDevice() {
    injectStyle();
    var host = document.getElementById("view-device");
    if (!host) return;
    host.innerHTML = "";

    var wrap = document.createElement("div");
    wrap.className = "dev-wrap";
    host.appendChild(wrap);

    // 标题 + 手动刷新
    var header = document.createElement("div");
    header.className = "dev-header";
    header.innerHTML = '<div class="dev-title">设备管理</div><button class="refresh-btn" id="dev-refresh">刷新</button>';
    wrap.appendChild(header);

    // 状态条
    var status = document.createElement("div");
    status.className = "dev-status";
    status.id = "dev-status";
    status.innerHTML = '<span class="dot"></span><span>正在连接后端...</span>';
    wrap.appendChild(status);

    // 今日统计
    wrap.appendChild(groupTitle("今日数据（手机端实时回传）"));
    var stats = document.createElement("div");
    stats.className = "dev-stats";
    stats.id = "dev-stats";
    wrap.appendChild(stats);

    // 设备
    wrap.appendChild(groupTitle("在线设备"));
    var devs = document.createElement("div");
    devs.className = "dev-list";
    devs.id = "dev-list";
    wrap.appendChild(devs);

    // 激活码
    wrap.appendChild(groupTitle("激活码"));
    wrap.appendChild(buildCodeToolbar());
    var codes = document.createElement("div");
    codes.className = "code-list";
    codes.id = "dev-codes";
    wrap.appendChild(codes);

    // 充值（支付宝）
    wrap.appendChild(groupTitle("充值 / 购买激活码"));
    var pay = document.createElement("div");
    pay.id = "pay-section";
    wrap.appendChild(pay);
    renderPay(pay);

    document.getElementById("dev-refresh").addEventListener("click", function () {
      setStatus("connecting", "正在刷新...");
      loadData();
    });

    loadData();
  }

  function setStatus(cls, html) {
    var s = document.getElementById("dev-status");
    if (!s) return;
    s.className = "dev-status " + cls;
    s.innerHTML = html;
  }

  /* ---------- 数据填充（初始 + 每 12 秒自动刷新） ---------- */
  function loadData() {
    var status = document.getElementById("dev-status");
    var stats = document.getElementById("dev-stats");
    var devList = document.getElementById("dev-list");
    var codeList = document.getElementById("dev-codes");
    if (!status) return; // 设备页未渲染

    Promise.all([Backend.overview(), Backend.listDevices(), Backend.listCodes()])
      .then(function (res) {
        var ov = res[0], devs = res[1], codes = res[2];
        if (ov.code !== 0) {
          setStatus("err", '<span class="dot"></span><span>后端未启动或不可用（' + esc(ov.message || "error") + '）</span>');
          stats.innerHTML = ""; devList.innerHTML = ""; codeList.innerHTML = "";
          return;
        }
        setStatus("ok", '<span class="dot"></span><span>后端已连接 · ' + esc(BASE || location.origin) +
          ' · ' + (ov.data.deviceCount || 0) + ' 台设备 · ' + (ov.data.onlineCount || 0) + ' 在线</span>');
        renderStats(stats, ov.data.today || {});
        renderDevices(devList, devs.data || []);
        renderCodes(codeList, codes.data || []);
      })
      .catch(function () {
        setStatus("err", '<span class="dot"></span><span>后端未启动（请先运行 node server.js）</span>');
        stats.innerHTML = ""; devList.innerHTML = ""; codeList.innerHTML = "";
      });
  }

  /* 自动刷新：每 12 秒，仅当「设备」页可见时拉数据 */
  var _polling = false;
  function ensurePolling() {
    if (_polling) return;
    _polling = true;
    setInterval(function () {
      var host = document.getElementById("view-device");
      if (!host || host.classList.contains("hidden")) return;
      loadData();
    }, 12000);
  }

  function renderStats(box, today) {
    box.innerHTML = "";
    var total = 0;
    STAT_LABELS.forEach(function (t) { total += (today[t[0]] || 0); });

    var bar = document.createElement("div");
    bar.className = "dev-total";
    bar.innerHTML = '今日总计 <b>' + total + '</b> 次操作';
    box.appendChild(bar);

    var grid = document.createElement("div");
    grid.style.cssText = "display:grid;grid-template-columns:repeat(4,1fr);gap:8px";
    STAT_LABELS.forEach(function (t) {
      var d = document.createElement("div");
      d.className = "dstat";
      d.innerHTML = '<div class="ico">' + t[1] + '</div><div class="num">' + (today[t[0]] || 0) +
        '</div><div class="lbl">' + t[2] + '</div>';
      grid.appendChild(d);
    });
    box.appendChild(grid);
  }

  function renderDevices(box, list) {
    box.innerHTML = "";
    if (!list.length) {
      box.innerHTML = '<div class="dev-empty">暂无设备绑定<br>手机端调用 POST /dke/login 激活后会自动出现在这里</div>';
      return;
    }
    list.forEach(function (d) {
      var item = document.createElement("div");
      item.className = "dev-item";
      var expired = d.expireAt && Date.now() > d.expireAt;
      var badge = expired ? '<span class="badge exp">已过期</span>'
        : (d.online ? '<span class="badge on">在线</span>' : '<span class="badge off">离线</span>');
      item.innerHTML =
        '<div class="di-top"><span class="di-id">' + esc(d.deviceId) + '</span>' +
        '<span class="acts">' + badge +
        '<button class="mini-btn danger" data-unbind="' + esc(d.deviceId) + '">解绑</button></span></div>' +
        '<div class="di-meta">' + esc((d.brand || "") + " " + (d.model || "") + " · Android " + (d.androidVersion || "-")) + '</div>' +
        '<div class="di-meta">到期 ' + fmtDate(d.expireAt) + '）' + expireLabel(d.expireAt) + '）· 心跳 ' + fmtTime(d.lastSeenAt) + '</div>';
      item.querySelector('[data-unbind]').addEventListener("click", function () {
        if (!confirm("确定解绑该设备？将同时释放其激活码并清除统计）")) return;
        Backend.deleteDevice(d.deviceId).then(function (r) {
          notify(r.code === 0 ? "已解绑" : (r.message || "操作失败"));
          loadData();
        });
      });
      box.appendChild(item);
    });
  }

  function buildCodeToolbar() {
    var tb = document.createElement("div");
    tb.className = "code-toolbar";
    tb.innerHTML = '<label>时长(天)</label><input id="code-days" type="number" value="30" min="1">';
    [1, 5, 10].forEach(function (n) {
      var b = document.createElement("button");
      b.className = "mini-btn";
      b.textContent = "生成 " + n + " 个";
      b.addEventListener("click", function () {
        var days = parseInt(document.getElementById("code-days").value, 10) || 30;
        Backend.createCodes(n, days).then(function (r) {
          notify(r.code === 0 ? "已生成 " + n + " 个激活码" : (r.message || "生成失败"));
          loadData();
        });
      });
      tb.appendChild(b);
    });
    return tb;
  }

  function renderCodes(box, list) {
    box.innerHTML = "";
    if (!list.length) {
      box.innerHTML = '<div class="dev-empty">暂无激活码，点击上方「生成」按钮创建</div>';
      return;
    }
    list.forEach(function (c) {
      var item = document.createElement("div");
      item.className = "code-item";
      var expired = c.usedAt && c.usedAt + c.durationDays * 86400000 < Date.now();
      var badge = c.usedBy
        ? (expired ? '<span class="badge exp">已过期</span>' : '<span class="badge used">已使用</span>')
        : '<span class="badge free">未使用</span>';
      var delBtn = !c.usedBy
        ? '<button class="mini-btn danger" data-del="' + esc(c.code) + '">删除</button>'
        : "";
      item.innerHTML =
        '<div class="di-top"><span class="code-word">' + esc(c.code) + '</span>' +
        '<span class="acts">' + badge +
        '<button class="mini-btn" data-copy="' + esc(c.code) + '">复制</button>' + delBtn + '</span></div>' +
        '<div class="di-meta">' + c.durationDays + ' 天' +
        (c.usedBy ? ' · 绑定 ' + esc(c.usedBy) : '') +
        ' · 创建 ' + fmtDate(c.createdAt) + '</div>';
      item.querySelector('[data-copy]').addEventListener("click", function () {
        copyText(c.code);
      });
      var del = item.querySelector('[data-del]');
      if (del) del.addEventListener("click", function () {
        if (!confirm("删除激活码 " + c.code + "？")) return;
        Backend.deleteCode(c.code).then(function (r) {
          notify(r.code === 0 ? "已删除" : (r.message || "删除失败"));
          loadData();
        });
      });
      box.appendChild(item);
    });
  }

  /* ---------- 充值 / 购买激活码 ---------- */
  var PAY_OPTIONS = [
    { amount: 99, codeCount: 1, days: 30, label: "1 个 / 30 天" },
    { amount: 199, codeCount: 3, days: 30, label: "3 个 / 30 天" },
    { amount: 499, codeCount: 10, days: 30, label: "10 个 / 30 天" },
  ];

  function renderPay(box) {
    box.innerHTML = "";
    var opts = document.createElement("div");
    opts.className = "pay-options";
    PAY_OPTIONS.forEach(function (o, i) {
      var b = document.createElement("button");
      b.className = "pay-opt" + (i === 0 ? " sel" : "");
      b.textContent = o.label + "  ¥" + o.amount;
      b.setAttribute("data-i", i);
      b.addEventListener("click", function () {
        Array.prototype.forEach.call(opts.children, function (c) { c.classList.remove("sel"); });
        b.classList.add("sel");
      });
      opts.appendChild(b);
    });
    box.appendChild(opts);

    var create = document.createElement("button");
    create.className = "pay-create";
    create.textContent = "生成订单（支付宝）";
    create.addEventListener("click", function () {
      var sel = opts.querySelector(".sel");
      var o = PAY_OPTIONS[sel ? parseInt(sel.getAttribute("data-i"), 10) : 0];
      startPay(o);
    });
    box.appendChild(create);

    var result = document.createElement("div");
    result.className = "pay-result";
    result.id = "pay-result";
    box.appendChild(result);
  }

  function startPay(o) {
    var result = document.getElementById("pay-result");
    result.innerHTML = '<div class="pay-loading">正在创建订单...</div>';
    Backend.createOrder(o.amount, o.codeCount, o.days).then(function (r) {
      if (r.code !== 0) {
        result.innerHTML = '<div class="pay-err">' + esc(r.message || "创建失败") + '</div>';
        return;
      }
      var d = r.data;
      result.innerHTML =
        '<div class="pay-order">订单号：<b>' + esc(d.orderNo) + '</b> · ¥' + d.amount + ' · ' +
        o.codeCount + ' 个 / ' + o.days + ' 天</div>';
      if (d.mode === "mock") {
        var btn = document.createElement("button");
        btn.className = "pay-mock";
        btn.textContent = "模拟支付（沙箱）";
        btn.addEventListener("click", function () {
          btn.disabled = true;
          Backend.mockPay(d.orderNo).then(function (m) {
            if (m.code === 0) {
              notify("支付成功，已发放 " + m.data.codes.length + " 个激活码");
              renderPayResult(result, m.data.codes);
              loadData();
            } else {
              btn.disabled = false;
              notify(m.message || "支付失败");
            }
          });
        });
        result.appendChild(btn);
      } else if (d.qrCode) {
        result.innerHTML += '<div class="pay-ok">请用支付宝扫码支付（当面付二维码）</div>';
      } else {
        result.innerHTML += '<div class="pay-err">未取到二维码：' + esc(d.raw || "") + '</div>';
      }
    }).catch(function () {
      result.innerHTML = '<div class="pay-err">后端未启动，无法创建订单</div>';
    });
  }

  function renderPayResult(box, codes) {
    box.innerHTML =
      '<div class="pay-ok">支付成功！已发放激活码：</div>' +
      '<div class="pay-codes">' + codes.map(esc).join("<br>") + '</div>';
  }

  /* ---------- 挂到引擎：切换到底部「设备」tab 时回调 ---------- */
  Engine.on("renderDevice", renderDevice);
  ensurePolling();
})();
