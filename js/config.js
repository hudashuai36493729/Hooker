/* =========================================================================
 * 获客引擎 —— 任务配置（镜像 deekeScript.json 的结构与字段）
 * 本文件只存数据：底部菜单 / 平台 / 各平台任务分组与参数 / 设置项。
 * 结构对齐原版 deekeScript.json 的 bottomMenus / homeGroups(methods+params) /
 * settingLists；参数 type 支持 9 种（switch/text/textArea/numberRange/digit/
 * number/checkboxGroup/radio/notice），由 engine.js 统一渲染。
 * ========================================================================= */
(function () {
  "use strict";

  /* ---------- 复用的复选项 ---------- */
  var HOURS = [];
  var HOUR_VALUES = [];
  for (var h = 0; h < 24; h++) { HOURS.push(h + "时"); HOUR_VALUES.push(h); }

  var SEX = ["女", "男", "未知"];
  var SEX_VALUES = [0, 1, 2];

  /* 频率类参数（点赞/评论/关注/私信/五连赞）通用生成，减少重复 */
  function rates(prefix) {
    return [
      { type: "numberRange", label: "点赞频率（%）", name: prefix + "zan_rate", value: 100, min: 0, max: 100, step: 1 },
      { type: "numberRange", label: "评论频率（%）", name: prefix + "comment_rate", value: 100, min: 0, max: 100, step: 1 },
      { type: "numberRange", label: "关注频率（%）", name: prefix + "focus_rate", value: 1, min: 0, max: 100, step: 1 },
      { type: "numberRange", label: "私信频率（%）", name: prefix + "private_msg_rate", value: 1, min: 0, max: 100, step: 1 },
      { type: "numberRange", label: "评论区五连赞频率（%）", name: prefix + "comment_area_zan_rate", value: 100, min: 0, max: 100, step: 1 },
    ];
  }
  /* 筛选类参数（性别/最小年龄/最大年龄/运行时间）通用生成 */
  function filters(prefix) {
    return [
      { type: "checkboxGroup", label: "性别", name: prefix + "run_sex", children: SEX, values: SEX_VALUES },
      { type: "numberRange", label: "最小年龄", name: prefix + "run_min_age", value: 0, min: 0, max: 100, step: 1 },
      { type: "numberRange", label: "最大年龄", name: prefix + "run_max_age", value: 100, min: 0, max: 100, step: 1 },
      { type: "checkboxGroup", label: "运行时间", name: prefix + "run_hour", children: HOURS, values: HOUR_VALUES },
    ];
  }

  window.DEEKE_CONFIG = {

    name: "Hooker",
    slogan: "自动获客 · 拓客引流",
    version: "1.0.0",

    /* ---------- 底部菜单 ---------- */
    bottomMenus: [
      { title: "首页", type: "home", icon: "home" },
      { title: "话术库", type: "speech", icon: "speech" },
      { title: "采集", type: "grab", icon: "grab" },
      { title: "设备", type: "device", icon: "device" },
      { title: "设置", type: "setting", icon: "setting" },
    ],

    /* ---------- 平台 ---------- */
    platforms: [
      { key: "dy", name: "抖音" },
      { key: "xhs", name: "小红书" },
      { key: "ks", name: "快手" },
      { key: "wx", name: "视频号" },
    ],

    /* =====================================================================
     * 首页任务分组（照 deekeScript.json 的 groups → methods）
     * ===================================================================== */
    homeGroups: [

      /* ---------------- 抖音（DY） ---------------- */
      {
        platform: "dy",
        groups: [

          /* --- 万能引流 --- */
          {
            title: "万能引流",
            methods: [
              {
                title: "推荐营销", desc: "自动观看推荐视频，点赞/评论/关注/私信拓客", hot: true,
                params: [
                  { type: "numberRange", label: "延长观看时长（秒）", name: "toker_view_video_second", value: 12, min: 0, max: 60, step: 1 },
                  { type: "textArea", label: "关键词筛选（多个使用逗号隔开）", name: "toker_view_video_keywords", value: "", notice: "* 关键词不填则操作所有" },
                ].concat(rates("toker_")).concat([
                  { type: "textArea", label: "用户IP筛选（多个使用逗号隔开）", name: "toker_view_video_ip", value: "", notice: "* 如：湖北；IP不填则操作所有" },
                ]).concat(filters("toker_")),
              },
              {
                title: "同城营销", desc: "定位同城，自动点赞/评论/关注/私信",
                params: [
                  { type: "text", label: "城市名称", name: "toker_city_name", value: "", notice: "* 不填写则操作默认城市\n* 注意，填写的城市必须在抖音同城的列表中" },
                  { type: "numberRange", label: "延长观看时长（秒）", name: "toker_city_view_video_second", value: 12, min: 0, max: 30, step: 1 },
                  { type: "textArea", label: "关键词筛选（多个使用逗号隔开）", name: "toker_city_view_video_keywords", value: "", notice: "* 关键词不填则操作所有" },
                ].concat(rates("toker_city_")).concat([
                  { type: "numberRange", label: "同城距离（公里内，设置最大则不限制距离）", name: "toker_city_distance", value: 100, min: 1, max: 100, step: 1 },
                  { type: "textArea", label: "用户IP筛选（多个使用逗号隔开）", name: "toker_city_view_video_ip", value: "", notice: "* 如：湖北；IP不填则操作所有" },
                ]).concat(filters("toker_city_")),
              },
              {
                title: "一键取赞", desc: "快速取消视频点赞",
                params: [
                  { type: "notice", title: "帮助你快速取消视频点赞~" },
                ],
              },
              {
                title: "一键取关", desc: "快速取消单向关注用户",
                params: [
                  { type: "notice", title: "帮助你快速取消单向关注（你关注他，他没有关注你）的用户~" },
                  { type: "switch", label: "互相关注取关", name: "task_dy_cancel_focus_mutual_switch", value: false },
                ],
              },
              {
                title: "粉丝回访", desc: "回访粉丝，增加粉丝粘性",
                params: [
                  { type: "notice", title: "粉丝回访，能增加粉丝粘性~" },
                ],
              },
            ],
          },

          /* --- 同行截流 --- */
          {
            title: "同行截流",
            methods: [
              {
                title: "粉丝截流", desc: "从同行粉丝列表精准拓客",
                params: [
                  { type: "numberRange", label: "私信频率（%）", name: "fansSetting_privateRate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "关注频率（%）", name: "fansSetting_focusRate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "点赞频率（%）", name: "fansSetting_zanRate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "评论频率（%）", name: "fansSetting_commentRate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "digit", label: "粉丝数（不低于）", name: "fansSetting_fansMinCount", value: 0 },
                  { type: "digit", label: "粉丝数（不超过）", name: "fansSetting_fansMaxCount", value: 10000 },
                  { type: "digit", label: "作品数（不低于）", name: "fansSetting_worksMinCount", value: 0 },
                  { type: "digit", label: "作品数（不超过）", name: "fansSetting_worksMaxCount", value: 10000 },
                  { type: "number", label: "操作次数", name: "fansSetting_opCount", value: 100 },
                  { type: "text", label: "抖音账号", name: "fansSetting_account", value: "", notice: "*如果输入UID（非抖音号），需要在UID前面加上“#”" },
                ],
              },
              {
                title: "关注截流", desc: "从同行关注列表精准拓客",
                params: [
                  { type: "numberRange", label: "私信频率（%）", name: "focusSetting_privateRate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "关注频率（%）", name: "focusSetting_focusRate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "点赞频率（%）", name: "focusSetting_zanRate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "评论频率（%）", name: "focusSetting_commentRate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "digit", label: "粉丝数（不低于）", name: "focusSetting_fansMinCount", value: 0 },
                  { type: "digit", label: "粉丝数（不超过）", name: "focusSetting_fansMaxCount", value: 10000 },
                  { type: "digit", label: "作品数（不低于）", name: "focusSetting_worksMinCount", value: 0 },
                  { type: "digit", label: "作品数（不超过）", name: "focusSetting_worksMaxCount", value: 10000 },
                  { type: "number", label: "操作次数", name: "focusSetting_opCount", value: 100 },
                  { type: "text", label: "抖音账号", name: "focusSetting_account", value: "", notice: "*如果输入UID（非抖音号），需要在UID前面加上“#”" },
                ],
              },
              {
                title: "评论区截流", desc: "按评论关键词精准私信/评论",
                params: [
                  { type: "textArea", label: "输入账号（多账号使用逗号隔开）", name: "task_dy_toker_comment_account", value: "", notice: "*可以输入UID，需要在输入框前面加上“#”" },
                  { type: "textArea", label: "评论关键词（多关键词使用逗号隔开）", name: "task_dy_toker_comment_kw", value: "" },
                ],
              },
              {
                title: "直播间截流", desc: "直播间内自动关注/私信用户",
                params: [
                  { type: "textArea", label: "输入抖音账号（正在直播）", name: "task_dy_toker_live_account", value: "", notice: "*可以输入UID（非抖音号），需要在UID前面加上“#”" },
                  { type: "numberRange", label: "前多少名不操作", name: "task_dy_toker_live_index", value: 5, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "点赞/评论视频频率（%）", name: "task_dy_toker_live_comment_user_video_rate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "switch", label: "直播间关注用户", name: "task_dy_toker_live_focus_switch", value: false },
                  { type: "switch", label: "直播间私信用户", name: "task_dy_toker_live_private_switch", value: false },
                  { type: "numberRange", label: "用户操作间隔（秒）", name: "task_dy_toker_live_focus_rate", value: 0, min: 5, max: 100, step: 5 },
                ],
              },
              {
                title: "粉丝群截流", desc: "粉丝群内自动点赞/评论/私信",
                params: [
                  { type: "textArea", label: "群名称|群主账号、昵称（支持模糊搜索）", name: "task_dy_fans_group", value: "" },
                  { type: "numberRange", label: "搜索结果的第几个群", name: "task_dy_fans_group_index", value: 1, min: 1, max: 8, step: 1 },
                  { type: "number", label: "前多少名不操作", name: "task_dy_fans_group_begin", value: 0 },
                  { type: "numberRange", label: "首作品点赞频率", name: "task_dy_fans_group_zan_rate", value: 25, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "首作品评论频率", name: "task_dy_fans_group_comment_rate", value: 25, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "关注频率", name: "task_dy_fans_group_focus_rate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "私信频率", name: "task_dy_fans_group_private_rate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "switch", label: "私信蓝V卡片（仅限蓝V账号）", name: "task_dy_fans_group_private_lanv", value: false },
                  { type: "number", label: "点赞停留（秒）", name: "task_dy_fans_group_zan_wait_", value: 5 },
                  { type: "number", label: "评论停留（秒）", name: "task_dy_fans_group_comment_wait_", value: 5 },
                  { type: "number", label: "私信停留（秒）", name: "task_dy_fans_group_private_wait_", value: 5 },
                  { type: "number", label: "关注停留（秒）", name: "task_dy_fans_group_focus_wait_", value: 5 },
                  { type: "number", label: "账号操作间隔（秒）", name: "task_dy_fans_group_account_wait_", value: 5 },
                ],
              },
              {
                title: "智能询盘", desc: "搜索视频，匹配触发关键词自动操作",
                params: [
                  { type: "textArea", label: "询盘关键词", name: "task_dy_search_inquiry", value: "" },
                  { type: "textArea", label: "触发关键词（多个使用逗号隔开）", name: "task_dy_search_inquiry_kws", value: "" },
                  { type: "numberRange", label: "刷视频数量", name: "task_dy_search_inquiry_count", value: 10, min: 1, max: 1000, step: 1 },
                  { type: "notice", title: "* 搜索视频，对视频标题符合关键词的评论区用户（评论内容匹配到“触发关键词”）进行操作" },
                ],
              },
            ],
          },

          /* --- 养号涨粉 --- */
          {
            title: "养号涨粉",
            methods: [
              {
                title: "垂直养号", desc: "按关键词刷视频养号涨粉",
                params: [
                  { type: "textArea", label: "关键词", name: "task_dy_search_vertical", value: "" },
                  { type: "numberRange", label: "点赞频率（%）", name: "task_dy_search_zan_rate", value: 10, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "评论频率（%）", name: "task_dy_search_comment_rate", value: 10, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "关注频率（%）", name: "task_dy_search_focus_rate", value: 10, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "刷视频数量", name: "task_dy_search_count", value: 10, min: 10, max: 5000, step: 10 },
                ],
              },
              {
                title: "快速涨粉", desc: "多账号点赞/评论/收藏快速涨粉",
                params: [
                  { type: "textArea", label: "输入账号（多账号每行输入一个）", name: "task_dy_fans_inc_accounts", value: "", notice: "*可以输入UID，需要在输入框前面加上“#”" },
                  { type: "notice", title: "视频赞概率+评论赞概率+收藏概率=100%" },
                  { type: "numberRange", label: "视频赞频率（%）", name: "task_dy_fans_inc_video_zan_rate", value: 5, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "评论频率（%）", name: "task_dy_fans_inc_comment_rate", value: 5, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "收藏频率（%）", name: "task_dy_fans_inc_collection_rate", value: 5, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "主页停留时长（秒）", name: "task_dy_fans_inc_user_page_wait", value: 5, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "视频停留时长（秒）", name: "task_dy_fans_inc_user_video_wait", value: 5, min: 0, max: 100, step: 1 },
                ],
              },
              {
                title: "喜欢截流", desc: "操作对方喜欢列表的视频",
                params: [
                  { type: "textArea", label: "对方抖音账号", name: "task_dy_consum_account", value: "", notice: "* 如果对方是你关注的账号，可以使用“+抖音号”的方式" },
                  { type: "numberRange", label: "操作视频数", name: "task_dy_consum_account_videoCount", value: 10, min: 10, max: 5000, step: 10 },
                ],
              },
            ],
          },

          /* --- 精准拓客 --- */
          {
            title: "精准拓客",
            methods: [
              {
                title: "轻松拓客", desc: "粉丝/关注界面自动拓客",
                params: [
                  { type: "numberRange", label: "运行次数", name: "task_dy_qingsong_tuoke_run_count", value: 10, min: 1, max: 1000, step: 1 },
                  { type: "numberRange", label: "操作平均间隔（秒）", name: "task_dy_qingsong_tuoke_interval", value: 5, min: 1, max: 100, step: 1 },
                  { type: "numberRange", label: "主页平均停留时间（秒）", name: "task_dy_qingsong_tuoke_home_wait", value: 5, min: 1, max: 100, step: 1 },
                  { type: "numberRange", label: "作品平均停留时间（秒）", name: "task_dy_qingsong_tuoke_work_wait", value: 5, min: 2, max: 100, step: 1 },
                  { type: "number", label: "粉丝数量不少于", name: "task_dy_qingsong_tuoke_min_fans", value: 0 },
                  { type: "number", label: "粉丝数量不大于", name: "task_dy_qingsong_tuoke_max_fans", value: 10000 },
                  { type: "number", label: "作品数大于", name: "task_dy_qingsong_tuoke_min_work", value: 1 },
                  { type: "checkboxGroup", label: "功能", name: "task_dy_qingsong_tuoke_op", children: ["关注", "私信", "首作品点赞"], values: [0, 2] },
                  { type: "checkboxGroup", label: "私信模式", name: "task_dy_qingsong_tuoke_private_type", children: ["对普通用户私信", "对蓝V用户私信"], values: [] },
                  { type: "notice", title: "功能说明：在其他账号的 “粉丝” 或者 “关注” 界面运行，系统会对用户首作品点赞。" },
                ],
              },
              {
                title: "赞回访", desc: "回赞列表用户作品",
                params: [
                  { type: "numberRange", label: "运行次数", name: "task_dy_zan_back_run_count", value: 10, min: 1, max: 300, step: 1 },
                  { type: "numberRange", label: "操作平均间隔（秒）", name: "task_dy_zan_back_interval", value: 5, min: 1, max: 100, step: 1 },
                  { type: "numberRange", label: "主页平均停留时间（秒）", name: "task_dy_zan_back_home_wait", value: 5, min: 1, max: 100, step: 1 },
                  { type: "numberRange", label: "作品平均停留时间（秒）", name: "task_dy_zan_back_work_wait", value: 5, min: 2, max: 100, step: 1 },
                  { type: "number", label: "粉丝数量不少于", name: "task_dy_zan_back_min_fans", value: 0 },
                  { type: "number", label: "粉丝数量不大于", name: "task_dy_zan_back_max_fans", value: 10000 },
                  { type: "number", label: "作品数大于", name: "task_dy_zan_back_min_work", value: 1 },
                  { type: "checkboxGroup", label: "功能", name: "task_dy_zan_back_op", children: ["关注", "私信", "首作品点赞"], values: [0, 2] },
                  { type: "notice", title: "功能说明：在我的 “作品” -> “评论” 页的 “点赞” 列表界面运行，对列表用户的作品回赞。" },
                ],
              },
              {
                title: "好友转化", desc: "精准筛选粉丝/关注进行推广",
                params: [
                  { type: "numberRange", label: "运行次数", name: "task_dy_friend_change_run_count", value: 10, min: 1, max: 1000, step: 5 },
                  { type: "numberRange", label: "操作平均间隔（秒）", name: "task_dy_friend_change_interval", value: 5, min: 1, max: 100, step: 1 },
                  { type: "numberRange", label: "主页平均停留时间（秒）", name: "task_dy_friend_change_home_wait", value: 5, min: 1, max: 100, step: 1 },
                  { type: "numberRange", label: "作品平均停留时间（秒）", name: "task_dy_friend_change_work_wait", value: 5, min: 2, max: 100, step: 1 },
                  { type: "number", label: "粉丝数量不少于", name: "task_dy_friend_change_min_fans", value: 0 },
                  { type: "number", label: "粉丝数量不大于", name: "task_dy_friend_change_max_fans", value: 10000 },
                  { type: "number", label: "作品数大于", name: "task_dy_friend_change_min_work", value: 1 },
                  { type: "checkboxGroup", label: "性别", name: "task_dy_friend_gender", children: SEX, values: SEX_VALUES },
                  { type: "checkboxGroup", label: "功能", name: "task_dy_friend_change_op", children: ["关注", "私信", "首作品点赞"], values: [0, 2] },
                  { type: "checkboxGroup", label: "私信模式", name: "task_dy_friend_change_private_type", children: ["对普通用户私信", "对蓝V用户私信"], values: [] },
                  { type: "notice", title: "功能说明：在其他账号的 “粉丝” 或者 “关注” 界面运行，系统会根据相关筛选条件执行相应的任务。（适用于寻找客户，对同行的精准粉丝进行推广引流）" },
                ],
              },
            ],
          },

          /* --- UID拓客 --- */
          {
            title: "UID拓客",
            methods: [
              {
                title: "UID私信", desc: "按UID批量关注/私信",
                params: [
                  { type: "textArea", label: "UID（每行一个）", name: "task_dy_toker_uid_account", value: "" },
                  { type: "numberRange", label: "操作平均间隔（秒）", name: "task_dy_toker_uid_interval", value: 5, min: 1, max: 100, step: 1 },
                  { type: "checkboxGroup", label: "功能", name: "task_dy_toker_uid_op", children: ["关注", "私信"], values: [0, 1] },
                  { type: "notice", title: "请确保后台弹窗权限已打开" },
                ],
              },
              {
                title: "UID邀约", desc: "按UID自动分享蓝V卡片邀约",
                params: [
                  { type: "textArea", label: "UID（每行一个）", name: "task_dy_toker_invite_account", value: "" },
                  { type: "numberRange", label: "操作平均间隔（秒）", name: "task_dy_toker_invite_interval", value: 5, min: 1, max: 100, step: 1 },
                  { type: "notice", title: "注意：蓝V账号，需要创建卡片，这个功能将会自动分享第一个卡片" },
                ],
              },
            ],
          },

          /* --- 其他功能 --- */
          {
            title: "其他功能",
            methods: [
              {
                title: "精准行业", desc: "按行业关键词精准搜索拓客",
                params: [
                  { type: "numberRange", label: "私信频率（%）", name: "searchUserSetting_privateRate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "关注频率（%）", name: "searchUserSetting_focusRate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "点赞频率（%）", name: "searchUserSetting_zanRate", value: 40, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "评论频率（%）", name: "searchUserSetting_commentRate", value: 25, min: 0, max: 100, step: 1 },
                  { type: "digit", label: "粉丝数（不低于）", name: "searchUserSetting_fansMinCount", value: 0 },
                  { type: "digit", label: "粉丝数（不超过）", name: "searchUserSetting_fansMaxCount", value: 50000 },
                  { type: "digit", label: "作品数（不低于）", name: "searchUserSetting_worksMinCount", value: 0 },
                  { type: "digit", label: "作品数（不超过）", name: "searchUserSetting_worksMaxCount", value: 10000 },
                  { type: "number", label: "操作次数", name: "searchUserSetting_opCount", value: 2000 },
                  { type: "text", label: "行业关键词", name: "searchUserSetting_keyword", value: "" },
                ],
              },
              {
                title: "AI回复", desc: "AI自动回复评论/私信",
                params: [
                  { type: "radio", label: "同时启动功能", name: "ai_back_comment_run_other_fun", value: "0", options: [
                    { label: "--请选择--", value: "0" }, { label: "推荐营销", value: "1" }, { label: "同城营销", value: "2" }, { label: "垂直养号", value: "3" },
                  ] },
                  { type: "switch", label: "评论回复", name: "ai_back_comment_switch", value: true },
                  { type: "switch", label: "私信回复", name: "ai_back_friend_private_switch", value: true, notice: "* 不包含陌生人私信" },
                  { type: "switch", label: "陌生人私信回复", name: "ai_back_private_switch", value: true },
                  { type: "number", label: "操作间隔（分钟）", name: "ai_back_minitue", value: 5 },
                  { type: "notice", title: "* 默认为5分钟，表示每间隔5分钟处理一次回复\n* 注意，消息量越大，操作间隔也应该设置的越小 \n* 如果开启了“其他功能”，则表示其他功能运行时间" },
                ],
              },
              {
                title: "团购营销", desc: "团购商家自动赞/评/私信",
                params: [
                  { type: "text", label: "团购商家名称", name: "task_dy_team_buy_name", value: "", notice: "* 如果没有匹配的商家，则进入搜索结果的一个商家" },
                  { type: "textArea", label: "操作次数", name: "task_dy_team_buy_op_count", value: "10" },
                  { type: "numberRange", label: "赞频率（%）", name: "task_dy_team_buy_zan_rate", value: 50, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "评论频率（%）", name: "task_dy_team_buy_comment_rate", value: 50, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "私信频率（%）", name: "task_dy_team_buy_private_rate", value: 50, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "操作间隔", name: "task_dy_team_buy_wait", value: 5, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "滑动灵敏度", name: "task_dy_team_buy_swipe", value: 50, min: 20, max: 100, step: 1 },
                  { type: "notice", title: "* 确保用户列表可以被操作" },
                ],
              },
              {
                title: "直播间弹幕", desc: "直播间自动发弹幕互动",
                params: [
                  { type: "textArea", label: "输入账号（正在直播中）", name: "task_dy_live_barrage_account", value: "", notice: "*可以输入UID，需要在UID前面加上“#”" },
                  { type: "numberRange", label: "操作最大间隔时间（秒）", name: "task_dy_live_barrage_second", value: 5, min: 5, max: 300, step: 1 },
                  { type: "numberRange", label: "点赞频率（%）", name: "task_dy_live_barrage_zan_rate", value: 5, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "弹幕频率（%）", name: "task_dy_live_barrage_comment_rate", value: 5, min: 0, max: 100, step: 1 },
                  { type: "textArea", label: "弹幕内容（一行为一条弹幕）", name: "task_dy_live_barrage_comments", value: "六六六\n厉害了\n😄😄" },
                  { type: "switch", label: "弹幕带表情", name: "task_dy_live_barrage_comment_emoji_switch", value: false },
                ],
              },
              {
                title: "视频截流", desc: "对指定视频评论区用户操作",
                params: [
                  { type: "textArea", label: "输入视频链接（每个链接一行）", name: "task_dy_toker_comment_video", value: "", notice: "* 请填写正确的链接\n* 请确保视频有评论内容" },
                  { type: "textArea", label: "评论关键词（多关键词使用逗号隔开）", name: "task_dy_toker_comment_kw", value: "" },
                ],
              },
              {
                title: "评论截流II", desc: "按排序/时长/关键词搜视频截流",
                params: [
                  { type: "radio", label: "排序依据", name: "task_dy_toker_live_video_sort", value: "0", options: [
                    { label: "综合排序", value: "0" }, { label: "最新发布", value: "1" }, { label: "最多点赞", value: "2" },
                  ] },
                  { type: "radio", label: "发布时间", name: "task_dy_toker_live_video_time", value: "0", options: [
                    { label: "不限", value: "0" }, { label: "一天内", value: "1" }, { label: "一周内", value: "2" }, { label: "半年内", value: "3" },
                  ] },
                  { type: "radio", label: "视频时长", name: "task_dy_toker_live_video_minute", value: "0", options: [
                    { label: "不限", value: "0" }, { label: "1分钟以下", value: "1" }, { label: "1-5分钟", value: "2" }, { label: "5分钟以上", value: "3" },
                  ] },
                  { type: "radio", label: "搜索范围", name: "task_dy_toker_live_video_random", value: "0", options: [
                    { label: "不限", value: "0" }, { label: "关注的人", value: "1" }, { label: "最近看过", value: "2" }, { label: "还未看过", value: "3" },
                  ] },
                  { type: "text", label: "视频搜索关键词", name: "task_dy_toker_live_video_title", value: "" },
                  { type: "textArea", label: "评论关键词（多关键词使用逗号隔开）", name: "task_dy_toker_live_video_comment_keyword", value: "" },
                  { type: "numberRange", label: "评论赞频率", name: "task_dy_toker_live_video_zan_comment_rate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "回复评论（%）", name: "task_dy_toker_live_video_comment_comment_rate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "私信频率", name: "task_dy_toker_live_video_private_rate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "关注频率", name: "task_dy_toker_live_video_focus_rate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "回复作品首评频率（%）", name: "task_dy_toker_live_video_comment_first_comment_rate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "操作间隔（秒）", name: "task_dy_toker_live_video_second", value: 0, min: 5, max: 100, step: 5 },
                  { type: "notice", title: "* 私信、关注、评论赞、回复评论，四者会按照概率执行，并且只执行其中一个" },
                ],
              },
            ],
          },
        ],
      },

      /* ---------------- 小红书（XHS） ---------------- */
      {
        platform: "xhs",
        groups: [
          {
            title: "万能引流",
            methods: [
              {
                title: "万能营销", desc: "自动观看笔记，点赞/评论/关注/私信",
                params: [
                  { type: "switch", label: "同城营销", name: "toker_xhs_is_city", value: false },
                  { type: "numberRange", label: "操作间隔（秒）", name: "toker_xhs_op_second", value: 1, min: 1, max: 60, step: 1 },
                  { type: "numberRange", label: "观看时长（秒）", name: "toker_xhs_view_video_second", value: 12, min: 5, max: 60, step: 1 },
                  { type: "textArea", label: "关键词筛选（多个使用逗号隔开）", name: "toker_xhs_view_video_keywords", value: "", notice: "* 关键词不填则操作所有" },
                  { type: "textArea", label: "笔记IP筛选（多个使用逗号隔开）", name: "toker_xhs_view_video_ip", value: "", notice: "* 如：湖北；IP不填则操作所有，视频则不筛选" },
                  { type: "numberRange", label: "点赞频率（%）", name: "toker_xhs_zan_rate", value: 25, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "评论频率（%）", name: "toker_xhs_comment_rate", value: 20, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "关注频率（%）", name: "toker_focus_rate", value: 1, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "私信频率（%）", name: "toker_xhs_private_msg_rate", value: 1, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "评论区点赞频率（%）", name: "toker_comment_area_zan_rate", value: 25, min: 0, max: 100, step: 1 },
                  { type: "checkboxGroup", label: "性别", name: "toker_xhs_run_sex", children: SEX, values: SEX_VALUES },
                  { type: "numberRange", label: "最小年龄", name: "toker_xhs_run_min_age", value: 18, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "最大年龄", name: "toker_xhs_run_max_age", value: 100, min: 0, max: 100, step: 1 },
                  { type: "checkboxGroup", label: "运行时间", name: "toker_xhs_run_hour", children: HOURS, values: [10, 11, 12, 15, 17, 18, 20, 21, 22] },
                ],
              },
              {
                title: "同行拓客", desc: "同行粉丝/关注界面精准拓客",
                params: [
                  { type: "numberRange", label: "运行次数", name: "task_xhs_fans_run_count", value: 10, min: 1, max: 300, step: 1 },
                  { type: "numberRange", label: "操作平均间隔（秒）", name: "task_xhs_fans_interval", value: 5, min: 1, max: 100, step: 1 },
                  { type: "numberRange", label: "主页平均停留时间（秒）", name: "task_xhs_fans_home_wait", value: 5, min: 1, max: 100, step: 1 },
                  { type: "numberRange", label: "作品平均停留时间（秒）", name: "task_xhs_fans_work_wait", value: 5, min: 2, max: 100, step: 1 },
                  { type: "number", label: "粉丝数量不少于", name: "task_xhs_fans_min_fans", value: 0 },
                  { type: "number", label: "粉丝数量不大于", name: "task_xhs_fans_max_fans", value: 10000 },
                  { type: "number", label: "作品数大于", name: "task_xhs_fans_min_work", value: 1 },
                  { type: "checkboxGroup", label: "功能", name: "task_xhs_fans_op", children: ["关注", "私信", "首作品点赞"], values: [0, 2] },
                  { type: "notice", title: "功能说明：在其他账号的 “粉丝” 或者 “关注” 界面运行……作品数限制，只针对“粉丝”界面。（适用于寻找客户，对同行的精准粉丝进行推广引流）" },
                ],
              },
              {
                title: "赞回访", desc: "回赞列表用户作品",
                params: [
                  { type: "numberRange", label: "运行次数", name: "task_xhs_zan_back_run_count", value: 10, min: 1, max: 300, step: 1 },
                ],
              },
            ],
          },
          {
            title: "同行截流",
            methods: [
              {
                title: "评论区截流", desc: "按评论关键词精准私信/评论",
                params: [
                  { type: "textArea", label: "输入账号（多账号使用逗号隔开）", name: "task_xhs_toker_comment_account", value: "" },
                  { type: "textArea", label: "评论关键词（多关键词使用逗号隔开）", name: "task_xhs_toker_comment_kw", value: "" },
                  { type: "textArea", label: "IP筛选（多个使用逗号隔开）", name: "task_xhs_toker_comment_ip", value: "" },
                  { type: "numberRange", label: "每轮休息时间（秒）", name: "task_xhs_toker_comment_sleep_second", value: 600, min: 0, max: 3600, step: 1 },
                ],
              },
              {
                title: "智能询盘", desc: "搜索笔记匹配触发关键词操作",
                params: [
                  { type: "textArea", label: "询盘关键词", name: "task_xhs_search_inquiry", value: "" },
                  { type: "textArea", label: "触发关键词（多个使用逗号隔开）", name: "task_xhs_search_inquiry_kws", value: "" },
                  { type: "numberRange", label: "刷视频数量", name: "task_xhs_search_inquiry_count", value: 10, min: 1, max: 1000, step: 1 },
                ],
              },
            ],
          },
          {
            title: "其他功能",
            methods: [
              {
                title: "用户ID私信", desc: "按USER_ID批量关注/私信",
                params: [
                  { type: "textArea", label: "USER_ID（每行一个）", name: "task_xhs_toker_uid_account", value: "" },
                  { type: "numberRange", label: "操作平均间隔（秒）", name: "task_xhs_toker_uid_interval", value: 5, min: 1, max: 100, step: 1 },
                  { type: "checkboxGroup", label: "功能", name: "task_xhs_toker_uid_op", children: ["关注", "私信"], values: [0, 1] },
                  { type: "notice", title: "请确保后台弹窗权限已打开" },
                ],
              },
              {
                title: "AI回复", desc: "AI自动回复评论/私信",
                params: [
                  { type: "radio", label: "同时启动功能", name: "ai_xhs_back_comment_run_other_fun", value: "0", options: [
                    { label: "--请选择--", value: "0" }, { label: "万能营销", value: "1" }, { label: "垂直养号", value: "2" },
                  ] },
                  { type: "switch", label: "评论回复", name: "ai_xhs_back_comment_switch", value: true },
                  { type: "switch", label: "私信回复", name: "ai_xhs_back_friend_private_switch", value: true, notice: "* 不包含陌生人私信" },
                  { type: "switch", label: "陌生人私信回复", name: "ai_xhs_back_private_switch", value: true },
                  { type: "number", label: "操作间隔（分钟）", name: "ai_xhs_back_minitue", value: 5 },
                  { type: "notice", title: "* 默认为5分钟，表示每间隔5分钟处理一次回复" },
                ],
              },
              {
                title: "垂直养号", desc: "按关键词刷笔记养号",
                params: [
                  { type: "text", label: "关键词", name: "task_xhs_yanghao_keyword", value: "" },
                  { type: "numberRange", label: "操作平均间隔（秒）", name: "task_xhs_yanghao_interval", value: 5, min: 1, max: 100, step: 1 },
                  { type: "numberRange", label: "评论频率（%）", name: "task_xhs_yanghao_comment_rate", value: 15, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "点赞频率（%）", name: "task_xhs_yanghao_zan_rate", value: 20, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "收藏频率（%）", name: "task_xhs_yanghao_collect_rate", value: 5, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "刷作品总数", name: "task_xhs_yanghao_count", value: 100, min: 1, max: 3000, step: 1 },
                ],
              },
            ],
          },
        ],
      },

      /* ---------------- 快手（KS） ---------------- */
      {
        platform: "ks",
        groups: [
          {
            title: "万能引流",
            methods: [
              {
                title: "推荐营销", desc: "自动观看视频，点赞/评论/关注/私信",
                params: [
                  { type: "numberRange", label: "观看时长（秒）", name: "toker_ks_view_video_second", value: 12, min: 5, max: 60, step: 1 },
                  { type: "textArea", label: "关键词筛选（多个使用逗号隔开）", name: "toker_ks_view_video_keywords", value: "", notice: "* 关键词不填则操作所有" },
                ].concat(rates("toker_ks_")).concat([
                  { type: "textArea", label: "IP筛选（多个使用逗号隔开）", name: "toker_ks_view_video_ip", value: "", notice: "* 如：湖北；IP不填则操作所有" },
                ]).concat(filters("toker_ks_")),
              },
              {
                title: "同城营销", desc: "定位同城，自动点赞/评论/关注/私信",
                params: [
                  { type: "numberRange", label: "观看时长（秒）", name: "toker_ks_city_view_video_second", value: 12, min: 5, max: 30, step: 1 },
                  { type: "textArea", label: "关键词筛选（多个使用逗号隔开）", name: "toker_ks_city_view_video_keywords", value: "", notice: "* 关键词不填则操作所有" },
                ].concat(rates("toker_ks_city_")).concat([
                  { type: "numberRange", label: "同城距离（公里内）", name: "toker_ks_city_distance", value: 100, min: 1, max: 100, step: 1 },
                  { type: "textArea", label: "IP筛选（多个使用逗号隔开）", name: "toker_ks_city_view_video_ip", value: "", notice: "* 如：湖北；IP不填则操作所有" },
                ]).concat(filters("toker_ks_city_")),
              },
              {
                title: "精准行业", desc: "按行业精准搜索用户拓客",
                params: [
                  { type: "numberRange", label: "私信频率（%）", name: "ks_searchUserSetting_privateRate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "关注频率（%）", name: "ks_searchUserSetting_focusRate", value: 0, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "点赞频率（%）", name: "ks_searchUserSetting_zanRate", value: 40, min: 0, max: 100, step: 1 },
                  { type: "numberRange", label: "评论频率（%）", name: "ks_searchUserSetting_commentRate", value: 25, min: 0, max: 100, step: 1 },
                  { type: "digit", label: "粉丝数（不低于）", name: "ks_searchUserSetting_fansMinCount", value: 0 },
                  { type: "digit", label: "粉丝数（不超过）", name: "ks_searchUserSetting_fansMaxCount", value: 50000 },
                  { type: "digit", label: "作品数（不低于）", name: "ks_searchUserSetting_worksMinCount", value: 0 },
                  { type: "digit", label: "作品数（不超过）", name: "ks_searchUserSetting_worksMaxCount", value: 10000 },
                  { type: "number", label: "操作次数", name: "ks_searchUserSetting_opCount", value: 2000 },
                  { type: "notice", title: "功能说明：点击“保存并运行”进入软件搜索页，切换到“用户列表”，然后再点击右侧按钮执行" },
                ],
              },
            ],
          },
          {
            title: "其他功能",
            methods: [
              {
                title: "评论区截流", desc: "按评论关键词精准私信/评论",
                params: [
                  { type: "textArea", label: "输入账号（多账号使用逗号隔开）", name: "task_ks_toker_comment_account", value: "" },
                  { type: "textArea", label: "评论关键词（多关键词使用逗号隔开）", name: "task_ks_toker_comment_kw", value: "" },
                ],
              },
              {
                title: "智能询盘", desc: "搜索视频匹配触发关键词操作",
                params: [
                  { type: "textArea", label: "询盘关键词", name: "task_ks_search_inquiry", value: "" },
                  { type: "textArea", label: "触发关键词（多个使用逗号隔开）", name: "task_ks_search_inquiry_kws", value: "" },
                  { type: "numberRange", label: "刷视频数量", name: "task_ks_search_inquiry_count", value: 10, min: 1, max: 1000, step: 1 },
                ],
              },
            ],
          },
        ],
      },

      /* ---------------- 视频号（WX） ---------------- */
      {
        platform: "wx",
        groups: [
          {
            title: "万能引流",
            methods: [
              {
                title: "推荐营销", desc: "自动观看视频，点赞/评论/关注/私信",
                params: [
                  { type: "numberRange", label: "观看时长（秒）", name: "toker_wx_view_video_second", value: 12, min: 5, max: 60, step: 1 },
                  { type: "textArea", label: "关键词筛选（多个使用逗号隔开）", name: "toker_wx_view_video_keywords", value: "", notice: "* 关键词不填则操作所有" },
                ].concat(rates("toker_wx_")).concat([
                  { type: "textArea", label: "IP筛选（多个使用逗号隔开）", name: "toker_wx_view_video_ip", value: "", notice: "* 如：湖北；IP不填则操作所有" },
                  { type: "checkboxGroup", label: "性别", name: "toker_wx_run_sex", children: SEX, values: SEX_VALUES },
                  { type: "checkboxGroup", label: "运行时间", name: "toker_wx_run_hour", children: HOURS, values: HOUR_VALUES },
                ]),
              },
              {
                title: "评论区截流", desc: "按评论关键词精准私信/评论",
                params: [
                  { type: "textArea", label: "输入昵称（多昵称使用逗号隔开）", name: "task_wx_toker_comment_account", value: "" },
                  { type: "textArea", label: "评论关键词（多关键词使用逗号隔开）", name: "task_wx_toker_comment_kw", value: "" },
                  { type: "numberRange", label: "每轮休息时间（秒）", name: "task_wx_toker_comment_sleep_second", value: 600, min: 0, max: 3600, step: 1 },
                ],
              },
              {
                title: "智能询盘", desc: "搜索视频匹配触发关键词操作",
                params: [
                  { type: "textArea", label: "询盘关键词", name: "task_wx_search_inquiry", value: "" },
                  { type: "textArea", label: "触发关键词（多个使用逗号隔开）", name: "task_wx_search_inquiry_kws", value: "" },
                  { type: "numberRange", label: "刷视频数量", name: "task_wx_search_inquiry_count", value: 10, min: 1, max: 1000, step: 1 },
                ],
              },
            ],
          },
        ],
      },
    ],

    /* =====================================================================
     * 设置列表（照 deekeScript.json 的 settingLists）
     * ===================================================================== */
    settingLists: [
      { title: "联系客服", type: "customerService", icon: "💬", description: "客服微信：Hooker" },
      { title: "功能说明", type: "help", icon: "📖", description: "查看软件完整功能与使用说明",
        doc: [
          { h: "一、软件简介", items: [
            "Hooker 是一套「网页端 + 后端 + 手机端」三端自动获客软件，功能结构参考 DeekeScript/ad-deeke，代码为独立重写。",
            "网页端负责管理（任务配置、话术库、采集数据、设备、统计），手机端（AutoX.js 脚本）真正在手机上执行自动化操作。",
          ] },
          { h: "二、三端架构", items: [
            "网页端（浏览器打开 http://localhost:8080）：首页任务卡片、话术库、采集、设备管理、设置。",
            "后端（Node.js，server.js，端口 8080）：设备配对、任务下发、采集回传、AI 话术转发、激活码与充值（模拟/真实支付宝）。",
            "手机端（AutoX.js 脚本包 mobile/）：从后端拉取任务，用无障碍在抖音/小红书/快手/视频号上自动执行。",
          ] },
          { h: "三、使用流程", items: [
            "① 启动后端：双击「启动后端.bat」或运行 node server.js。",
            "② 网页端「设备」页点击「生成 1 个」激活码，记下 DKE-XXXX-XXXX-XXXX。",
            "③ 手机安装 AutoX.js → 开启无障碍等权限 → 把 mobile/ 传到手机 Scripts/ → 在 lib/protocol.js 填电脑 IP、main.js 填激活码 → 运行 main.js 完成激活绑定。",
            "④ 网页端首页选平台（抖音/小红书/快手/视频号）→ 点任务卡片 → 填参数 → 点「保存并运行」下发到手机。",
            "⑤ 手机端重启 main.js 拉取任务执行，数据在「设备」页实时查看。",
          ] },
          { h: "四、抖音任务（已真机验证）", items: [
            "评论区截流：搜索目标账号 → 进主页 → 打开作品 → 评论区按关键词筛选 → 点赞评论 → 进评论者主页 → 关注/私信 → 采集回传。",
            "视频截流：按视频链接逐个打开视频 → 对评论区做截流操作。",
            "UID私信：按抖音号/UID 搜索进主页 → 关注 + 私信。",
            "直播间弹幕：进入直播间 → 自动点赞 + 发送弹幕。",
          ] },
          { h: "五、抖音其他任务（有脚本框架，待真机校准）", items: [
            "推荐营销 / 同城营销 / 垂直养号 / 快速涨粉 / 喜欢截流 / 赞回访 / 评论截流II / UID邀约。",
            "小红书 / 快手 / 视频号：任务与参数已配置，评论区截流等脚本已照原版结构写好，控件可用 tools/calibrate.js 在真机 dump 后校准。",
          ] },
          { h: "六、AI 智能话术", items: [
            "设置 → 智能话术：选择服务商（DeepSeek / 豆包 / 智谱），填 API Key 与模型，点「保存设置」同步到后端。",
            "开启后，手机端评论/私信话术由 AI 实时生成；未开启时使用话术库里的固定话术。",
            "API Key 只保存在后端 server/ai.config.json，不会泄露到网页端。",
          ] },
          { h: "七、激活码与充值", items: [
            "设备页「充值 / 购买激活码」：选套餐 → 生成订单 → 模拟支付（沙箱）→ 自动发放激活码。",
            "支付宝真实收款需在 server/pay.config.json 配置企业 appId、RSA2 私钥与支付宝公钥，详见 docs/DEPLOY.md。",
          ] },
          { h: "八、注意事项", items: [
            "首次使用建议用小号、低频率（10%~20%）测试，避免封号。",
            "自动化操作可能违反平台协议，存在封号风险，请合规使用。",
            "手机端更新代码后需完全退出 AutoX.js 再重新打开（清除 require 缓存）。",
          ] },
        ] },
      {
        title: "智能话术", type: "settingService", icon: "🤖", ai: true, test: true,
        params: [
          { type: "switch", label: "开启AI智能话术", name: "setting_ai_switch", value: false },
          { type: "radio", label: "AI服务商", name: "setting_ai_provider", value: "deepseek", options: [
            { label: "DeepSeek", value: "deepseek" }, { label: "豆包(火山)", value: "doubao" }, { label: "智谱GLM", value: "zhipu" },
          ] },
          { type: "text", label: "API Key", name: "setting_ai_api_key", value: "" },
          { type: "text", label: "模型名称", name: "setting_ai_model", value: "deepseek-chat" },
          { type: "textArea", label: "角色描述", name: "setting_ai_role", value: "你是一个评论大师，可以对用户的标题进行犀利的评论，同时能赢得用户的好感度" },
          { type: "switch", label: "私信不使用AI话术", name: "setting_ai_private_switch", value: true },
          { type: "notice", title: "* 开启后评论/私信将用 AI 实时生成（先点「保存设置」同步到后端）\n* 模型示例：deepseek-chat / doubao-1-5-pro-32k / glm-4-flash\n* API Key 只保存在后端 server/ai.config.json，不泄露到前端" },
        ],
      },
      {
        title: "远程控制", type: "settingService", icon: "🖥️",
        params: [
          { type: "switch", label: "允许远程控制", name: "setting_group_run", value: false },
          { type: "numberRange", label: "Http请求间隔(秒)", name: "setting_group_run_second", value: 10, min: 1, max: 300, step: 1 },
          { type: "notice", title: "* 开启开关后，需要打开无障碍开关、悬浮窗开关、图色权限；并且保持软件在主界面 \n\n* 进入当前页，打开开关，返回后，即开启远程控制\n\n* 进入当前页，关闭开关，返回后，即可关闭远程控制" },
        ],
      },
      { title: "数据统计", type: "statistics", icon: "📊", description: "查看获客数据统计（statistics.js）" },
      { title: "上传日志", type: "uploadLog", icon: "📤", description: "上传运行日志到服务端" },
      { title: "系统升级", type: "updateApp", icon: "🔄", description: "检查并升级到最新版本" },
      { title: "清理数据", type: "clear", icon: "🗑️", description: "确定清理嘛？" },
      {
        title: "举报中心", type: "qiwei", icon: "🚨",
        params: [
          { type: "notice", title: "如果我们的代理商有侵犯到你的权益，请立即举报！" },
          { type: "text", label: "举报人", name: "qiwei_name", value: "" },
          { type: "text", label: "举报人手机号", name: "qiwei_mobile", value: "" },
          { type: "text", label: "举报人身份证号码", name: "qiwei_card_no", value: "" },
          { type: "textArea", label: "举报内容", name: "qiwei_content", value: "", placeholder: "请详细描述你举报该软件的原因，请不要恶意举报！" },
        ],
      },
    ],
  };
})();
