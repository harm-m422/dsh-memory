// dsh-memory — Client bundle: the Memory page inside Settings.
//
// One page, five parts: which model does the remembering, what it costs per turn,
// which scopes are enrolled (folded by default), the dream schedule, and a chat
// channel to it.
//
// The chat is deliberately stateless on the server: the message list lives in this
// component's state and nothing about the conversation is written to disk. Closing
// the panel throws the whole conversation away. The one thing that survives is a
// memory that was changed *with a reason* — that reason is stored on the record
// itself by the host, because otherwise the change has no provenance.
//
// The reason gate is enforced twice: the memory model is told to ask for one, and
// the host drops any change proposal that arrives without one. This page therefore
// treats `blocked` as "it wants a reason", not as an error.
//
// 版面规矩（和 dsh-guard-panel 同一套）：
//  · 主页只留标题、一行状态、按钮和结果数字。成段解释、路径、命令全部进 tooltip。
//  · 所有按钮 hover 变色、按下下沉；可点的行、开关、下拉都有底色反馈。
//  · 后台节奏（定时、重试、自动整理）不在页面上讲过程，只给结果（本周 2 次 / 上次 3 天前）。
//  · 文案跟着宿主语言走：require("@deepseek-ai/dsh-client-locale") → ctx.locale →
//    navigator.language → 英文；宿主切语言会重画。
//  · CSS 数值一律带单位（数字会被浏览器当非法值丢掉）。
//  · navigator.clipboard 不可用时退化成「选中文本 + 提示按 Ctrl+C」。
window.__ModuleLoader__.load({
	id: "dsh-memory",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		var React = require("react");
		var h = React.createElement;

		var API = "/dsh-memory";
		var DREAM_API = "/dsh-dream";
		var COPY_PREFIX = "dsh-memory-copy-";
		var DIM = "var(--dsw-alias-label-tertiary, #8a8a92)";
		var TEXT = "var(--dsw-alias-label-primary, #1a1a1a)";
		var SOFT = "var(--dsw-alias-label-secondary, #9a9aa2)";
		var BORDER = "var(--dsw-alias-border-l3, rgba(127,127,127,0.35))";
		var SURFACE = "var(--dsw-alias-bg-layer-2, rgba(127,127,127,0.08))";
		var ACCENT = "var(--dsw-alias-state-business-primary, #4a7dff)";
		var BAD = "var(--dsw-alias-state-error-primary, #c0392b)";
		var OK = "var(--dsw-alias-state-success-primary, #1d8a4e)";
		var MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";
		var HOVER = "rgba(127,127,127,0.16)";
		var HOVER_SOFT = "rgba(127,127,127,0.12)";
		var ACTIVE = "rgba(127,127,127,0.26)";
		var HIDDEN_TEXT = {
			position: "absolute", width: "1px", height: "1px", overflow: "hidden",
			clip: "rect(0 0 0 0)", whiteSpace: "nowrap", padding: "0", border: "0"
		};

		// 面板拿到的客户端 ctx：apply 时记下来，locale 服务从这里取。
		var PLUGIN_CTX = null;

		// ── 文案 ────────────────────────────────────────────────────────────────
		// 所有可见文字只从这里取。中文按原来的语气写，英文按宿主界面的语气写。
		var MESSAGES = {
			zh: {
				title: "记忆",
				layersTip: "记忆分四层：性格、二级、一级、本次对话。每轮结束主模型先向记忆模型汇报，它整理成一级记忆——顺序是它先知道，再回答你。",
				loading: "读取中…",
				loadFail: "读取失败",
				retry: "重试",
				refresh: "刷新",
				save: "保存",
				saving: "保存中…",
				saved: "已保存",
				saveFail: "保存失败",
				clear: "清除",
				clearFail: "清除失败",
				send: "发送",
				sending: "发送中…",
				expand: "展开",
				collapse: "收起",
				none: "—",
				statusReady: "已就绪",
				statusNotReady: "未就绪",
				statusEnv: "key 来自环境变量",
				statusHarness: "借用 harness 模型",
				statusKeySaved: "key 已保存",
				statusKeyMissing: "还缺一把 key",
				statusWeek: "本周 {n} 次",
				statusAgo: "上次 {n} 天前",
				statusToday: "上次今天",
				statusNever: "还没练过",
				statusTip: "模型 {model}（默认 {fallback}）\n{line}\n每轮结束先由它整理记忆，再回答你。",
				sectionModel: "记忆模型",
				labelModel: "模型",
				modelTip: "填模型名，失焦自动保存。默认 {fallback}。",
				labelThinking: "思考",
				thinkingAuto: "自动（接口默认）",
				thinkingEnabled: "强制开启",
				thinkingDisabled: "关闭",
				thinkingTip: "实测这个接口：reasoning_effort 基本无效，thinking:{type} 看起来能压掉推理，所以只给三态，不给骗人的档位。",
				labelKey: "API key",
				keyPlaceholderSet: "已配置，留空不改",
				keyPlaceholderEmpty: "sk-…",
				keyTipBase: "key 只写不读，页面上不会回显。",
				keyTipEnv: "环境变量 DSH_MEMORY_API_KEY 已设置，它优先于这里保存的值。",
				keyTipHarness: "没配 key 时借用 harness 默认模型；想指定就填一把。",
				keyTipSet: "已保存在 {path}（权限 600）。",
				keyTipUnset: "保存后写入 {path}（权限 600）。",
				keyNoInput: "没有输入新的 key",
				key404: "宿主还没加载 /dsh-memory/key——需要重启一次 harness",
				keySaved: "key 已保存",
				keyNotApplied: "key 未生效",
				keyCleared: "key 已清除",
				sectionCost: "每轮耗时",
				avgUnit: "ms 平均",
				costCalls: "共 {n} 次调用",
				costLast: "最近一次 {ms} ms",
				costToggleTip: "点标题展开按类型明细",
				costTip: "每轮结束记忆模型整理一次；这里只统计它花了多久。点标题展开按类型明细。",
				kindOrganise: "一级整理",
				kindConsolidate: "二级整理",
				kindConverse: "面板对话",
				kindError: "失败（{kind}）",
				sectionScopes: "接入记忆框架的档",
				scopesLine: "{scopes} 个作用域 · {facts} 条事实 · {entries} 条日志 · {sessions} 个会话",
				scopeTip: "记忆按作用域归档。点一个作用域复制名字。隐藏过 {hidden} 条（可恢复）。",
				scopeCopyTip: "点击复制作用域名",
				scopeCopied: "已复制作用域 {scope}",
				scopeEmpty: "还没有作用域接入",
				scopeFactsLine: "{facts} 事实 · {entries} 条",
				copySelected: "已选中文本，按 Ctrl+C 复制",
				copyFail: "复制失败",
				sectionDream: "做梦",
				dreamMissing: "做梦模块没装",
				dreamMissingTip: "dream.js 缺失或加载失败；记忆本身不受影响。",
				tidyLabel: "整理梦",
				practiceLabel: "练习梦",
				perWeek: "每周",
				perWeekTip: "每周整理 {n} 次",
				every: "每",
				daysUnit: "{n} 天",
				daysTip: "每 {n} 天练一次",
				nextLabel: "下次",
				notScheduled: "还没排",
				tidyCount: "本周 {n} 次",
				budget: "预算 {wan} 万 tokens / 次",
				lessonsTitle: "最近经验",
				lessonsTip: "这些是练习时自己写下的经验，来自模拟，不是事实。",
				tidyTip: "整理梦重建索引（timeline / index / terms）并合并重复。自动节奏由后台决定，这里只看本周做了几次。",
				practiceTip: "练习梦让模型按记忆给自己出题、在沙盒里回答，积累经验。自动只在非上班时段、机器不忙时开始；「练一次」会跳过时间窗。",
				practiceGateTip: "自动练习的当前条件：{why}",
				tidyRun: "现在整理",
				practiceRun: "现在练一次",
				runningTidy: "正在整理…",
				runningPractice: "正在练…（几十秒到一分钟）",
				runDone: "做完了：{steps}",
				runDonePlain: "做完了",
				runFail: "没做成：{why}",
				dreamConfigFail: "改不了：{why}",
				sectionChat: "和记忆模型说话",
				chatTip: "对话只在页面里，关掉就没了。要改记忆时它会给你要一个理由，理由存在被改的那条记录上。",
				chatEmpty: "还没有对话",
				chatPlaceholder: "问它记了什么…",
				chatBusyPlaceholder: "等待记忆模型…",
				chatReasonPlaceholder: "为什么改？（一句话）",
				chatReasonTip: "理由会存到被改的那条记忆上，之后能查到是谁为什么改的。",
				chatClear: "清空",
				chatClearTip: "关掉页面这段对话就没了。只有带理由改过的记忆会留下——理由存在那条记录上。",
				reasonNote: "它在动记忆之前要一个理由。",
				reasonRecorded: "修改理由：{why}",
				reasonSubmit: "提交",
				chatFail: "调用失败：{why}",
				refused: "宿主拒绝：{why}",
				chipLabel: "记忆",
				chipBroken: "记忆 未就绪",
				chipOn: "本会话由统一记忆保管：会带上相关记忆，也按流程写入。点一下断开（已有记忆不会删）。",
				chipOff: "本会话不接入统一记忆：不注入、不要求写入、不进目录。已有记忆不会被删除。点一下接入。",
				chip404: "宿主还没加载 /dsh-memory/toggle——需要重启一次 harness",
				chipFail: "切换失败：{why}"
			},
			en: {
				title: "Memory",
				layersTip: "Memory has four tiers: persona, tier-2, tier-1 and this conversation. Each turn ends with a report to the memory model, which turns it into tier-1 memory — it learns first, then answers.",
				loading: "Loading…",
				loadFail: "Could not load",
				retry: "Retry",
				refresh: "Refresh",
				save: "Save",
				saving: "Saving…",
				saved: "Saved",
				saveFail: "Save failed",
				clear: "Clear",
				clearFail: "Clear failed",
				send: "Send",
				sending: "Sending…",
				expand: "Show",
				collapse: "Hide",
				none: "—",
				statusReady: "Ready",
				statusNotReady: "Not ready",
				statusEnv: "key from environment",
				statusHarness: "using harness model",
				statusKeySaved: "key saved",
				statusKeyMissing: "no key yet",
				statusWeek: "{n} this week",
				statusAgo: "last {n} days ago",
				statusToday: "last today",
				statusNever: "not practiced yet",
				statusTip: "Model {model} (default {fallback})\n{line}\nAfter each turn it tidies the memory before the answer.",
				sectionModel: "Memory model",
				labelModel: "Model",
				modelTip: "Type a model name; it saves on blur. Default {fallback}.",
				labelThinking: "Thinking",
				thinkingAuto: "Auto (endpoint default)",
				thinkingEnabled: "Force on",
				thinkingDisabled: "Off",
				thinkingTip: "Measured on this endpoint: reasoning_effort does almost nothing, while thinking:{type} does drop the reasoning. Hence three honest states.",
				labelKey: "API key",
				keyPlaceholderSet: "Set — leave blank to keep",
				keyPlaceholderEmpty: "sk-…",
				keyTipBase: "The key is write-only: the page never shows it back.",
				keyTipEnv: "DSH_MEMORY_API_KEY is set; it wins over the value stored here.",
				keyTipHarness: "Without a key it borrows the harness model. Fill one in to override.",
				keyTipSet: "Stored in {path} (mode 600).",
				keyTipUnset: "On save it is written to {path} (mode 600).",
				keyNoInput: "No new key entered",
				key404: "The host has not loaded /dsh-memory/key yet — restart the harness once",
				keySaved: "Key saved",
				keyNotApplied: "Key did not take effect",
				keyCleared: "Key cleared",
				sectionCost: "Per-turn cost",
				avgUnit: "ms avg",
				costCalls: "{n} calls",
				costLast: "last {ms} ms",
				costToggleTip: "Click the title for the per-kind breakdown",
				costTip: "Each turn ends with one memory-model pass; this only measures how long it took. Click the title for the per-kind breakdown.",
				kindOrganise: "Tier-1 tidy",
				kindConsolidate: "Tier-2 merge",
				kindConverse: "Panel chat",
				kindError: "failed ({kind})",
				sectionScopes: "Wired into the memory framework",
				scopesLine: "{scopes} scopes · {facts} facts · {entries} log entries · {sessions} sessions",
				scopeTip: "Memory is filed by scope. Click a scope to copy its name. {hidden} hidden entries (recoverable).",
				scopeCopyTip: "Click to copy the scope name",
				scopeCopied: "Copied scope {scope}",
				scopeEmpty: "No scopes yet",
				scopeFactsLine: "{facts} facts · {entries} entries",
				copySelected: "Text selected — press Ctrl+C to copy",
				copyFail: "Copy failed",
				sectionDream: "Dreaming",
				dreamMissing: "Dream module not installed",
				dreamMissingTip: "dream.js is missing or failed to load; memory itself is unaffected.",
				tidyLabel: "Tidy dream",
				practiceLabel: "Practice dream",
				perWeek: "Per week",
				perWeekTip: "{n} tidy runs per week",
				every: "Every",
				daysUnit: "{n} days",
				daysTip: "Practice every {n} days",
				nextLabel: "Next",
				notScheduled: "not scheduled",
				tidyCount: "{n} this week",
				budget: "budget {k}k tokens / run",
				lessonsTitle: "Recent lessons",
				lessonsTip: "Notes it wrote while practicing; these come from a simulation, not from facts.",
				tidyTip: "The tidy dream rebuilds the index (timeline / index / terms) and merges duplicates. The schedule is decided in the background; this page only shows how often it ran.",
				practiceTip: "The practice dream makes the model quiz itself from memory and answer in a sandbox. Auto runs only outside work hours and when the machine is idle; “practice once” skips the time window.",
				practiceGateTip: "Current condition for an automatic run: {why}",
				tidyRun: "Tidy now",
				practiceRun: "Practice now",
				runningTidy: "Tidying…",
				runningPractice: "Practicing… (up to a minute)",
				runDone: "Done: {steps}",
				runDonePlain: "Done",
				runFail: "Failed: {why}",
				dreamConfigFail: "Could not change it: {why}",
				sectionChat: "Talk to the memory model",
				chatTip: "The conversation lives only in this page. When a change is needed it asks for a reason; the reason is stored on the record.",
				chatEmpty: "No conversation yet",
				chatPlaceholder: "Ask what it remembers…",
				chatBusyPlaceholder: "Waiting for the memory model…",
				chatReasonPlaceholder: "Why this change? (one line)",
				chatReasonTip: "The reason is stored on the record, so later you can see who changed it and why.",
				chatClear: "Clear",
				chatClearTip: "Closing the page drops this conversation. Only changes made with a reason stay — the reason lives on the record.",
				reasonNote: "It wants a reason before touching memory.",
				reasonRecorded: "Reason: {why}",
				reasonSubmit: "Submit",
				chatFail: "Call failed: {why}",
				refused: "Host refused: {why}",
				chipLabel: "Memory",
				chipBroken: "Memory · offline",
				chipOn: "This session is wired into shared memory: relevant memories come in, and it writes back. Click to disconnect (nothing is deleted).",
				chipOff: "This session is not wired in: no memories injected, no reports, not catalogued. Nothing is deleted. Click to connect.",
				chip404: "The host has not loaded /dsh-memory/toggle yet — restart the harness once",
				chipFail: "Toggle failed: {why}"
			}
		};

		// ── 语言检测 ────────────────────────────────────────────────────────────
		// 第一优先：宿主的 locale 包（模块级或 ctx 服务上的 getLocale()）。
		// 拿不到才退回浏览器语言，最后英文。
		var LOCALE_MODULE = null;
		try {
			var loadedLocaleModule = require("@deepseek-ai/dsh-client-locale");
			if (loadedLocaleModule !== null && (typeof loadedLocaleModule === "object" || typeof loadedLocaleModule === "function")) {
				LOCALE_MODULE = loadedLocaleModule;
			}
		} catch (e) { /* 没装 / 还没到货 → 往下退 */ }

		var LOCALE_SERVICE = null;
		var activeId = "";

		function snapshotId(target) {
			try {
				if (target === null || target === undefined) return "";
				var read = null;
				if (typeof target.getLocale === "function") read = target.getLocale;
				else if (typeof target.getSnapshot === "function") read = target.getSnapshot;
				if (read === null) return "";
				var snapshot = read.call(target);
				if (typeof snapshot === "string") return snapshot;
				if (snapshot !== null && typeof snapshot === "object") {
					var active = str(snapshot.active);
					if (active.length > 0) return active;
					var id = str(snapshot.id);
					if (id.length > 0) return id;
				}
			} catch (e) { /* 读不到就当没有 */ }
			return "";
		}
		function moduleLocaleId() {
			if (LOCALE_MODULE === null) return "";
			var id = snapshotId(LOCALE_MODULE);
			if (id.length > 0) return id;
			id = snapshotId(LOCALE_MODULE.default);
			if (id.length > 0) return id;
			return snapshotId(LOCALE_MODULE.locale);
		}
		function localeService() {
			if (LOCALE_SERVICE !== null) return LOCALE_SERVICE;
			if (PLUGIN_CTX === null) return null;
			try {
				if (typeof PLUGIN_CTX.get === "function") {
					var viaGet = PLUGIN_CTX.get("locale");
					if (viaGet !== null && viaGet !== undefined) { LOCALE_SERVICE = viaGet; return viaGet; }
				}
			} catch (e) { /* 未声明的服务读不到 */ }
			try {
				var direct = PLUGIN_CTX.locale;
				if (direct !== null && direct !== undefined) { LOCALE_SERVICE = direct; return direct; }
			} catch (e2) { /* 同上 */ }
			return null;
		}
		function contextLocaleId() {
			var service = localeService();
			if (service === null) return "";
			return snapshotId(service);
		}
		function browserLocaleId() {
			try {
				var nav = typeof navigator !== "undefined" ? navigator : null;
				if (nav === null || nav === undefined) return "";
				var language = str(nav.language);
				if (language.length > 0) return language;
				var languages = Array.isArray(nav.languages) ? nav.languages : [];
				for (var index = 0; index < languages.length; index++) {
					var one = str(languages[index]);
					if (one.length > 0) return one;
				}
			} catch (e) { /* 没有 navigator */ }
			return "";
		}
		function detectLocaleId() {
			var id = moduleLocaleId();
			if (id.length > 0) return id;
			id = contextLocaleId();
			if (id.length > 0) return id;
			id = browserLocaleId();
			return id.length > 0 ? id : "en";
		}
		function refreshLocale() {
			try {
				var id = detectLocaleId();
				if (id.length > 0) activeId = id;
			} catch (e) { /* 检测失败就继续用上一次的 */ }
		}
		function lang() {
			if (activeId.length === 0) refreshLocale();
			return /^zh/i.test(activeId) ? "zh" : "en";
		}
		function t(key, vars) {
			var language = lang();
			var dict = MESSAGES[language] !== undefined ? MESSAGES[language] : MESSAGES.en;
			var text = dict[key];
			if (typeof text !== "string") text = MESSAGES.en[key];
			if (typeof text !== "string") text = key;
			if (vars === null || vars === undefined) return text;
			for (var name in vars) {
				if (!Object.prototype.hasOwnProperty.call(vars, name)) continue;
				text = text.split("{" + name + "}").join(str(vars[name]));
			}
			return text;
		}
		// 宿主语言变了就重画：优先用 locale 服务的 subscribe，模块级有这个能力也接上。
		function subscribeLocale(listener) {
			var service = localeService();
			if (service !== null) {
				try {
					if (typeof service.subscribe === "function") {
						var off = service.subscribe(function () {
							try { refreshLocale(); listener(); } catch (e) { /* 订阅回调不能炸 */ }
						});
						if (typeof off === "function") return off;
					}
				} catch (e) { /* 退到模块级 */ }
			}
			if (LOCALE_MODULE !== null) {
				var seen = [];
				var candidates = [LOCALE_MODULE, LOCALE_MODULE.default, LOCALE_MODULE.locale];
				for (var index = 0; index < candidates.length; index++) {
					var one = candidates[index];
					if (one === null || one === undefined || seen.indexOf(one) >= 0) continue;
					seen.push(one);
					try {
						if (typeof one.subscribe === "function") {
							var undo = one.subscribe(function () {
								try { refreshLocale(); listener(); } catch (e) { /* 同上 */ }
							});
							if (typeof undo === "function") return undo;
						}
					} catch (e2) { /* 试下一个 */ }
				}
			}
			return null;
		}

		// ── 小工具 ──────────────────────────────────────────────────────────────
		function str(value) {
			if (value === null || value === undefined) return "";
			try { return String(value); } catch (e) { return ""; }
		}
		function num(value) {
			if (typeof value === "number") return Number.isFinite(value) ? value : null;
			if (typeof value === "string" && value.trim().length > 0) {
				var parsed = Number(value);
				return Number.isFinite(parsed) ? parsed : null;
			}
			return null;
		}
		function count(value) {
			var n = num(value);
			return n === null ? 0 : n;
		}
		function asArray(value) {
			return Array.isArray(value) ? value : [];
		}
		function pad2(value) {
			return String(value).padStart(2, "0");
		}
		function daysAgo(value) {
			var text = str(value);
			if (text.length === 0) return null;
			try {
				var at = new Date(text).getTime();
				if (!isFinite(at)) return null;
				var days = Math.floor((Date.now() - at) / 86400000);
				return days < 0 ? 0 : days;
			} catch (e) { return null; }
		}
		function formatNext(value) {
			var at = num(value);
			if (at === null || at <= 0) return t("notScheduled");
			try {
				var date = new Date(at);
				if (isNaN(date.getTime())) return t("notScheduled");
				return (date.getMonth() + 1) + "-" + date.getDate() + " " + pad2(date.getHours()) + ":" + pad2(date.getMinutes());
			} catch (e) { return t("notScheduled"); }
		}
		function whyOf(error) {
			var text = str(error && error.message);
			return text.length > 0 ? text : str(error);
		}
		function detailOf(result) {
			var body = result !== null && typeof result === "object" ? result.body : null;
			var message = body !== null && typeof body === "object" ? str(body.error) : "";
			if (message.length > 0) return message;
			var status = result !== null && typeof result === "object" ? num(result.status) : null;
			return status === null || status === 0 ? t("none") : "HTTP " + status;
		}

		// fetch 永远回一个对象、永远不 reject —— 面板里没有一个按钮需要写 .catch。
		function request(path, options) {
			var init = Object.assign({ credentials: "same-origin" }, options || {});
			init.headers = Object.assign({ "content-type": "application/json" }, init.headers || {});
			if (typeof fetch !== "function") return Promise.resolve({ ok: false, status: 0, body: {} });
			try {
				return fetch(API + path, init).then(function (response) {
					var status = response !== null && typeof response.status === "number" ? response.status : 0;
					var ok = response !== null && response.ok === true;
					var reading = response !== null && typeof response.json === "function"
						? response.json().then(function (body) { return body; }, function () { return {}; })
						: Promise.resolve({});
					return reading.then(function (body) {
						return { ok: ok, status: status, body: body !== null && typeof body === "object" ? body : {} };
					});
				}).catch(function () {
					return { ok: false, status: 0, body: {} };
				});
			} catch (e) {
				return Promise.resolve({ ok: false, status: 0, body: {} });
			}
		}
		function post(path, payload) {
			return request(path, { method: "POST", body: JSON.stringify(payload || {}) });
		}

		function selectText(id) {
			try {
				if (typeof document === "undefined" || typeof window === "undefined") return false;
				var node = document.getElementById(id);
				if (node === null || node === undefined) return false;
				if (typeof document.createRange !== "function" || typeof window.getSelection !== "function") return false;
				var range = document.createRange();
				range.selectNodeContents(node);
				var selection = window.getSelection();
				if (selection === null || selection === undefined || typeof selection.removeAllRanges !== "function") return false;
				selection.removeAllRanges();
				selection.addRange(range);
				return true;
			} catch (e) { return false; }
		}
		function writeClipboard(text) {
			try {
				var clip = typeof navigator !== "undefined" ? navigator.clipboard : null;
				if (clip === null || clip === undefined || typeof clip.writeText !== "function") return null;
				return clip.writeText(text);
			} catch (e) { return null; }
		}

		// ── 视觉：按钮 / 气泡 / 小标题 ─────────────────────────────────────────
		// 接触反馈：hover 变底色，按下再深一档并轻微下沉；主按钮用亮度。
		// 禁用态一概不响应（onMouseEnter 里先判 disabled）。
		function button(label, onClick, options) {
			var opts = options || {};
			var disabled = opts.disabled === true;
			var base = opts.base !== undefined ? opts.base : (opts.primary ? ACCENT : "transparent");
			var style = {
				padding: opts.small ? "3px 9px" : "6px 12px",
				borderRadius: 8,
				border: "1px solid " + (opts.border !== undefined ? opts.border : BORDER),
				background: base,
				color: opts.color !== undefined ? opts.color : (opts.primary ? "#fff" : "inherit"),
				cursor: disabled ? "not-allowed" : "pointer",
				opacity: disabled ? 0.45 : 1,
				fontSize: 12,
				lineHeight: "16px",
				flex: "none",
				whiteSpace: "nowrap",
				transition: "background 120ms ease, filter 120ms ease, transform 60ms ease"
			};
			function paint(el, state) {
				if (disabled) return;
				if (opts.primary) {
					el.style.filter = state === "active" ? "brightness(0.92)" : state === "hover" ? "brightness(1.12)" : "none";
					el.style.transform = state === "active" ? "translateY(1px)" : "none";
					return;
				}
				el.style.background = state === "active" ? ACTIVE
					: state === "hover" ? (opts.hover !== undefined ? opts.hover : HOVER)
					: base;
				el.style.transform = state === "active" ? "translateY(1px)" : "none";
			}
			return h("button", {
				type: "button",
				key: opts.key || label,
				title: opts.title || label,
				disabled: disabled,
				"aria-pressed": opts.pressed,
				onClick: function (event) {
					try { if (!disabled) onClick(event); } catch (e) { /* 按钮不能把面板带下去 */ }
				},
				onMouseEnter: function (event) { try { paint(event.currentTarget, "hover"); } catch (e) { /* 反馈失败不影响点击 */ } },
				onMouseLeave: function (event) { try { paint(event.currentTarget, "idle"); } catch (e) { /* 同上 */ } },
				onMouseDown: function (event) { try { paint(event.currentTarget, "active"); } catch (e) { /* 同上 */ } },
				onMouseUp: function (event) { try { paint(event.currentTarget, "hover"); } catch (e) { /* 同上 */ } },
				style: style
			}, label);
		}

		// 零 hook 的气泡：onMouseEnter 里 document.createElement 挂到 body，
		// onMouseLeave 移除。数字一律带单位（fontSize: 10 会被浏览器丢掉，
		// 就变成 16px —— 上一版「小窗字太大」就是这个原因）。
		var TIP_STYLE = {
			position: "fixed", zIndex: "2147483000", padding: "5px 7px", borderRadius: "6px",
			fontSize: "9px", lineHeight: "1.4", whiteSpace: "pre-wrap",
			background: "rgba(28,28,30,0.96)", color: "#f2f2f2",
			border: "1px solid rgba(255,255,255,0.12)",
			boxShadow: "0 6px 18px rgba(0,0,0,0.30)", pointerEvents: "none",
			maxWidth: "220px"
		};
		function Tip(props) {
			var text = str(props.text);
			function show(event) {
				try {
					var el = event.currentTarget;
					el.style.background = "rgba(127,127,127,0.18)";
					var r = el.getBoundingClientRect();
					// 全局只留一个气泡：两个 tooltip 挨在一起时，先清掉旧的气泡，
					// 否则上层盖住下层、下层还关不掉（用户实际踩到过）。
					var stale = document.querySelectorAll("[data-tip-bubble]");
					for (var i = 0; i < stale.length; i += 1) {
						if (stale[i].parentNode) stale[i].parentNode.removeChild(stale[i]);
					}
					var node = document.createElement("div");
					node.setAttribute("data-tip-bubble", "1");
					node.textContent = text;
					var width = Math.min(220, Math.max(150, (window.innerWidth || 800) - 32));
					var left = Math.max(8, Math.min(r.left, (window.innerWidth || 800) - width - 8));
					var top = r.bottom + 6;
					if (top + 72 > (window.innerHeight || 600)) top = Math.max(8, r.top - 64);
					for (var key in TIP_STYLE) node.style[key] = TIP_STYLE[key];
					node.style.left = left + "px";
					node.style.top = top + "px";
					node.style.width = width + "px";
					document.body.appendChild(node);
					el.__tip = node;
				} catch (e) { /* 画不出气泡不影响使用 */ }
			}
			function hide(event) {
				try {
					var el = event.currentTarget;
					el.style.background = "transparent";
					var node = el.__tip;
					if (node !== null && node !== undefined && node.parentNode) node.parentNode.removeChild(node);
					el.__tip = null;
				} catch (e) { /* 同上 */ }
			}
			return h("span", {
				"data-tip": text,
				"aria-label": text,
				tabIndex: 0,
				onMouseEnter: show,
				onMouseLeave: hide,
				onFocus: show,
				onBlur: hide,
				style: {
					position: "relative", display: "inline-flex", alignItems: "center",
					borderRadius: 6, padding: "2px 4px", margin: "-2px -4px",
					background: "transparent", transition: "background 120ms",
					cursor: "help", outline: "none", flex: "0 0 auto"
				}
			}, props.children);
		}

		// 每个 section 标题旁的小 ⓘ：说明在 tooltip 里，版面上只剩标题。
		function infoIcon(text, key) {
			return h(Tip, { key: key || "info", text: text },
				h("span", {
					style: {
						display: "inline-flex", alignItems: "center", justifyContent: "center",
						fontSize: 12, lineHeight: "1", color: DIM, cursor: "help", flex: "0 0 auto"
					}
				}, "ⓘ"));
		}

		function SectionTitle(props) {
			return h("div", { style: { display: "flex", alignItems: "center", gap: 6, marginBottom: 8 } },
				h("div", { style: { fontSize: 13, fontWeight: 600, letterSpacing: "0.2px" } }, props.title),
				props.tip ? infoIcon(props.tip) : null,
				props.right ? h("div", { style: { marginLeft: "auto", display: "flex", alignItems: "center", gap: 6 } }, props.right) : null);
		}

		function Section(props) {
			return h("div", { style: { marginBottom: 20 } },
				props.title !== undefined
					? h(SectionTitle, { title: props.title, tip: props.tip, right: props.right })
					: null,
				props.children);
		}

		function Field(props) {
			return h("div", { style: { display: "flex", gap: 8, alignItems: "center", marginBottom: 8, flexWrap: "wrap" } },
				h("span", { style: { fontSize: 12, color: DIM, minWidth: 64 } }, props.label),
				props.children);
		}

		function Switch(props) {
			var on = props.checked === true;
			var disabled = props.disabled === true;
			return h("button", {
				type: "button",
				role: "switch",
				"aria-checked": on,
				"aria-label": props.label,
				title: props.title || props.label,
				disabled: disabled,
				onClick: function () { try { if (!disabled) props.onChange(!on); } catch (e) { /* 开关不能炸面板 */ } },
				onMouseEnter: function (event) {
					try { if (!disabled) event.currentTarget.style.filter = "brightness(1.12)"; } catch (e) {}
				},
				onMouseLeave: function (event) {
					try { if (!disabled) event.currentTarget.style.filter = "none"; } catch (e) {}
				},
				onMouseDown: function (event) {
					try { if (!disabled) event.currentTarget.style.transform = "translateY(1px)"; } catch (e) {}
				},
				onMouseUp: function (event) {
					try { if (!disabled) event.currentTarget.style.transform = "none"; } catch (e) {}
				},
				style: {
					position: "relative", display: "inline-flex", alignItems: "center",
					width: "36px", height: "20px", padding: "2px", borderRadius: "10px",
					border: "1px solid " + (on ? "rgba(63,185,138,0.9)" : BORDER),
					background: on ? "rgba(63,185,138,0.85)" : "rgba(127,127,127,0.22)",
					cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.45 : 1,
					transition: "background 140ms ease, filter 120ms ease, transform 60ms ease",
					flex: "0 0 auto", boxSizing: "border-box"
				}
			}, h("span", {
				style: {
					display: "block", width: "14px", height: "14px", borderRadius: "7px",
					background: "#fff", transform: on ? "translateX(16px)" : "translateX(0)",
					transition: "transform 140ms ease", boxShadow: "0 1px 2px rgba(0,0,0,0.25)"
				}
			}));
		}

		function rowHover(event, on) {
			try { event.currentTarget.style.background = on ? "rgba(127,127,127,0.14)" : "transparent"; } catch (e) {}
		}

		/** A brain, drawn once: the page icon and the settings row's mark. */
		function Brain(props) {
			var size = props && props.size ? props.size : 22;
			return h("svg", {
				viewBox: "0 0 64 64", width: size, height: size, "aria-hidden": true,
				style: { display: "block", flex: "none" }
			},
				h("path", {
					d: "M28 12c-7 0-11 4-11 10 0 2-3 3-3 7s2 4 2 7-2 3-2 6c0 6 5 10 12 10 3 0 4-1 4-4V16c0-3-1-4-2-4z",
					fill: "none", stroke: "#8FE3C2", strokeWidth: 3, strokeLinejoin: "round"
				}),
				h("path", {
					d: "M36 12c7 0 11 4 11 10 0 2 3 3 3 7s-2 4-2 7 2 3 2 6c0 6-5 10-12 10-3 0-4-1-4-4V16c0-3 1-4 2-4z",
					fill: "none", stroke: "#3FB98A", strokeWidth: 3, strokeLinejoin: "round"
				}),
				h("path", { d: "M20 26h6M20 38h6M38 22h6M38 34h6M38 46h5", stroke: "#5A6274", strokeWidth: 2.5, strokeLinecap: "round" })
			);
		}

		/**
		 * The composer switch: is THIS session wired into the shared memory?
		 *
		 * Off means the session is not handed remembered facts, is not asked to
		 * report, and is not catalogued — nothing is deleted, and it can still be
		 * turned back on. The slot hands us `sessionId`, so the choice is per
		 * conversation rather than per deployment.
		 */
		function MemoryChip(props) {
			var sessionId = props && props.sessionId ? String(props.sessionId) : "";
			var offState = React.useState(null);
			var off = offState[0];
			var setOff = offState[1];
			var busyState = React.useState(false);
			var busy = busyState[0];
			var setBusy = busyState[1];
			// A failed toggle used to revert silently, which reads as "the switch is
			// broken". Say it instead: the commonest cause is a stale host half.
			var errState = React.useState("");
			var err = errState[0];
			var setErr = errState[1];

			React.useEffect(function () {
				if (sessionId.length === 0) return undefined;
				var alive = true;
				request("/panel?session=" + encodeURIComponent(sessionId)).then(function (result) {
					if (!alive || !result.ok) return;
					setOff(result.body.disabled === true);
				}).catch(function () { /* leave it hidden rather than guess */ });
				return function () { alive = false; };
			}, [sessionId]);

			// Undefined session (no conversation yet) or still loading: draw nothing.
			if (sessionId.length === 0 || off === null) return null;

			function toggle() {
				if (busy) return;
				var next = !off;
				setOff(next);
				setBusy(true);
				setErr("");
				post("/toggle", { session: sessionId, off: next }).then(function (result) {
					if (!result.ok) {
						setOff(off);
						setErr(result.status === 404 ? t("chip404") : t("chipFail", { why: detailOf(result) }));
						return;
					}
					setOff(result.body.disabled === true);
				}).catch(function (error) {
					setOff(off);
					setErr(t("chipFail", { why: whyOf(error) }));
				}).then(function () {
					setBusy(false);
				});
			}

			var on = !off;
			var broken = err.length > 0;
			return h("button", {
				type: "button",
				onClick: toggle,
				"aria-pressed": on,
				title: broken ? err : on ? t("chipOn") : t("chipOff"),
				onMouseEnter: function (event) {
					try { if (!busy) event.currentTarget.style.background = broken ? "rgba(244,121,107,0.22)" : on ? "rgba(63,185,138,0.24)" : "rgba(127,127,127,0.16)"; } catch (e) {}
				},
				onMouseLeave: function (event) {
					try { event.currentTarget.style.background = broken ? "rgba(244,121,107,0.16)" : on ? "rgba(63,185,138,0.16)" : "transparent"; } catch (e) {}
				},
				onMouseDown: function (event) {
					try { if (!busy) event.currentTarget.style.transform = "translateY(1px)"; } catch (e) {}
				},
				onMouseUp: function (event) {
					try { event.currentTarget.style.transform = "none"; } catch (e) {}
				},
				style: {
					display: "inline-flex",
					alignItems: "center",
					gap: "5px",
					height: "22px",
					padding: "0 8px",
					borderRadius: "11px",
					border: "1px solid " + (broken ? "rgba(244,121,107,0.75)" : on ? "rgba(63,185,138,0.55)" : BORDER),
					background: broken ? "rgba(244,121,107,0.16)" : on ? "rgba(63,185,138,0.16)" : "transparent",
					color: on ? "inherit" : DIM,
					fontSize: 11,
					lineHeight: "20px",
					cursor: busy ? "default" : "pointer",
					opacity: busy ? 0.6 : 1,
					flex: "none",
					whiteSpace: "nowrap",
					transition: "background 120ms ease, transform 60ms ease"
				}
			},
				h("span", {
					style: {
						display: "block",
						width: "7px",
						height: "7px",
						borderRadius: "4px",
						background: broken ? "#F4796B" : on ? "#3FB98A" : "transparent",
						border: broken || on ? "none" : "1px solid " + DIM
					}
				}),
				broken ? t("chipBroken") : t("chipLabel")
			);
		}

		// ── 面板 ────────────────────────────────────────────────────────────────
		function Panel() {
			var panelState = React.useState(null);
			var panel = panelState[0];
			var setPanel = panelState[1];
			var noteState = React.useState({ text: "", kind: "info" });
			var note = noteState[0] !== null && typeof noteState[0] === "object" ? noteState[0] : { text: "", kind: "info" };
			var setNote = noteState[1];
			var openState = React.useState(false);
			var scopesOpen = openState[0];
			var setScopesOpen = openState[1];
			var logState = React.useState([]);
			var chat = logState[0];
			var setChat = logState[1];
			var draftState = React.useState("");
			var draft = draftState[0];
			var setDraft = draftState[1];
			var busyState = React.useState(false);
			var busy = busyState[0];
			var setBusy = busyState[1];
			var askState = React.useState(null);
			var askingReason = askState[0];
			var setAskingReason = askState[1];
			var reasonState = React.useState("");
			var reason = reasonState[0];
			var setReason = reasonState[1];
			// The key is never rendered back: the field starts empty and only ever
			// holds what the person just typed.
			var keyDraftState = React.useState("");
			var keyDraft = keyDraftState[0];
			var setKeyDraft = keyDraftState[1];
			// 每轮耗时的明细默认收起：结果留在版面上，过程能忽略就忽略。
			var costState = React.useState(false);
			var costOpen = costState[0];
			var setCostOpen = costState[1];
			// "" | "tidy" | "practice" —— 正在跑的那件事，用来禁用按钮。
			var runState = React.useState("");
			var run = runState[0];
			var setRun = runState[1];
			// 语言切换时宿主会调订阅回调，这里只负责把组件重画一次。
			var setLocaleTick = React.useState(0)[1];

			function say(kind, text) {
				try { setNote({ text: str(text), kind: kind || "info" }); } catch (e) { /* 状态写不进去也不能炸 */ }
			}

			function load() {
				return request("/panel").then(function (result) {
					if (result.ok) {
						setPanel(result.body);
					} else {
						say("error", t("loadFail") + "：" + detailOf(result));
					}
				}).catch(function (error) {
					say("error", t("loadFail") + "：" + whyOf(error));
				});
			}

			React.useEffect(function () {
				try { load(); } catch (e) { /* useEffect 里的异常会打穿整页，必须拦住 */ }
				var unsubscribe = null;
				try {
					unsubscribe = subscribeLocale(function () {
						try { setLocaleTick(function (value) { var n = num(value); return (n === null ? 0 : n) + 1; }); } catch (e) { /* 重画失败不影响 */ }
					});
				} catch (e2) { unsubscribe = null; }
				return function () {
					try { if (typeof unsubscribe === "function") unsubscribe(); } catch (e3) { /* 退订失败不算事 */ }
				};
			}, []);

			function push(entry) {
				setChat(function (previous) {
					return asArray(previous).concat([entry]).slice(-40);
				});
			}

			function save(patch) {
				say("info", t("saving"));
				return post("/config", patch).then(function (result) {
					if (!result.ok) { say("error", t("saveFail") + "：" + detailOf(result)); return; }
					setPanel(function (previous) {
						if (previous === null || typeof previous !== "object") return previous;
						return Object.assign({}, previous, { config: result.body.config });
					});
					say("ok", t("saved"));
				}).catch(function (error) {
					say("error", t("saveFail") + "：" + whyOf(error));
				});
			}

			function saveKey() {
				var value = String(keyDraft || "").trim();
				if (value.length === 0) { say("info", t("keyNoInput")); return; }
				say("info", t("saving"));
				post("/key", { key: value }).then(function (result) {
					if (!result.ok) {
						say("error", result.status === 404 ? t("key404") : t("saveFail") + "：" + detailOf(result));
						return;
					}
					setKeyDraft("");
					setPanel(function (previous) {
						if (previous === null || typeof previous !== "object") return previous;
						return Object.assign({}, previous, {
							keySet: result.body.keySet === true,
							keyFromEnv: result.body.keyFromEnv === true
						});
					});
					say("ok", result.body.keySet ? t("keySaved") : t("keyNotApplied"));
				}).catch(function (error) {
					say("error", t("saveFail") + "：" + whyOf(error));
				});
			}

			function clearKey() {
				say("info", t("saving"));
				post("/key", { key: "" }).then(function (result) {
					if (!result.ok) {
						say("error", result.status === 404 ? t("key404") : t("clearFail") + "：" + detailOf(result));
						return;
					}
					setKeyDraft("");
					setPanel(function (previous) {
						if (previous === null || typeof previous !== "object") return previous;
						return Object.assign({}, previous, { keySet: result.body.keySet === true });
					});
					say("ok", t("keyCleared"));
				}).catch(function (error) {
					say("error", t("clearFail") + "：" + whyOf(error));
				});
			}

			function send(text, reasonText) {
				var message = String(text || "").trim();
				if (message.length === 0 || busy) return;
				if (!reasonText) push({ role: "user", text: message });
				setBusy(true);
				say("info", t("sending"));
				post("/chat", { message: message, reason: reasonText || "" }).then(function (result) {
					if (!result.ok) {
						push({ role: "memory", text: "（" + t("chatFail", { why: detailOf(result) }) + "）" });
						return;
					}
					push({ role: "memory", text: result.body.reply });
					if (result.body.applied) push({ role: "note", text: result.body.applied });
					if (result.body.refusal) push({ role: "note", text: t("refused", { why: result.body.refusal }) });
					if (result.body.blocked) {
						setAskingReason(message);
						push({ role: "note", text: t("reasonNote") });
					} else {
						setAskingReason(null);
					}
					load();
				}).catch(function (error) {
					push({ role: "memory", text: "（" + t("chatFail", { why: whyOf(error) }) + "）" });
				}).then(function () {
					setBusy(false);
					say("info", "");
				});
			}

			function submitReason() {
				var why = String(reason || "").trim();
				if (why.length === 0 || busy || askingReason === null) return;
				var message = askingReason;
				push({ role: "note", text: t("reasonRecorded", { why: why }) });
				setReason("");
				setAskingReason(null);
				send(message, why);
			}

			function setDream(query, doneKey) {
				say("info", t("saving"));
				fetch(DREAM_API + "/config?" + query, { method: "POST", credentials: "same-origin" })
					.then(function (response) {
						return response !== null && typeof response.json === "function"
							? response.json().then(function (body) { return body; }, function () { return null; })
							: null;
					})
					.then(function (body) {
						if (body === null || typeof body !== "object" || body.ok !== true) {
							say("error", t("dreamConfigFail", { why: body !== null && typeof body === "object" ? str(body.error) || t("none") : t("none") }));
							return;
						}
						say("ok", t(doneKey || "saved"));
						load();
					})
					.catch(function (error) {
						say("error", t("dreamConfigFail", { why: whyOf(error) }));
					});
			}

			function runDream(what) {
				if (run !== "" || busy) return;
				setRun(what);
				say("info", what === "practice" ? t("runningPractice") : t("runningTidy"));
				fetch(DREAM_API + "/run?what=" + encodeURIComponent(what), { method: "POST", credentials: "same-origin" })
					.then(function (response) {
						return response !== null && typeof response.json === "function"
							? response.json().then(function (body) { return body; }, function () { return null; })
							: null;
					})
					.then(function (body) {
						if (body !== null && typeof body === "object" && body.ok === true) {
							var steps = asArray(body.steps).map(str).join(" · ");
							say("ok", steps.length > 0 ? t("runDone", { steps: steps }) : t("runDonePlain"));
						} else {
							var errors = body !== null && typeof body === "object" ? asArray(body.errors).map(str).filter(function (one) { return one.length > 0; }) : [];
							var why = errors.length > 0 ? errors.join("; ")
								: body !== null && typeof body === "object" ? str(body.error) : "";
							say("error", t("runFail", { why: why.length > 0 ? why : t("none") }));
						}
						load();
					})
					.catch(function (error) {
						say("error", t("runFail", { why: whyOf(error) }));
					})
					.then(function () { setRun(""); });
			}

			function copyScope(index, scope) {
				if (scope.length === 0) return;
				function done() { say("ok", t("scopeCopied", { scope: scope })); }
				function fallback() {
					if (selectText(COPY_PREFIX + String(index))) say("info", t("copySelected"));
					else say("error", t("copyFail"));
				}
				var writing = writeClipboard(scope);
				if (writing === null) { fallback(); return; }
				if (writing !== null && typeof writing.then === "function") {
					writing.then(done, fallback);
					return;
				}
				done();
			}

			if (panel === null) {
				return h("div", { style: { padding: "4px 2px", display: "flex", gap: 10, alignItems: "center", color: DIM, fontSize: 12 } },
					h("span", null, note.text.length > 0 ? note.text : t("loading")),
					note.kind === "error" ? button(t("retry"), function () { say("info", ""); load(); }, { key: "retry" }) : null);
			}

			var config = panel.config !== null && typeof panel.config === "object" ? panel.config : {};
			var stats = panel.stats !== null && typeof panel.stats === "object" ? panel.stats : {};
			var scopes = asArray(panel.scopes);
			var dream = panel.dream !== null && typeof panel.dream === "object" ? panel.dream : null;
			var model = str(config.model);
			var fallback = str(panel.modelDefault);
			var fromEnv = panel.keyFromEnv === true;
			var harness = panel.harnessModel === true;
			var keySet = panel.keySet === true;
			var ready = fromEnv || keySet || harness;
			var keyLine = fromEnv ? t("statusEnv") : harness ? t("statusHarness") : keySet ? t("statusKeySaved") : t("statusKeyMissing");
			var practiceState = dream !== null && dream.state !== null && typeof dream.state === "object" ? dream.state : null;
			var tidyState = practiceState !== null && practiceState.tidy !== null && typeof practiceState.tidy === "object" ? practiceState.tidy : null;
			var practice = practiceState !== null && practiceState.practice !== null && typeof practiceState.practice === "object" ? practiceState.practice : null;
			var practiceDays = practice !== null ? daysAgo(practice.lastAt) : null;
			var lastText = practiceDays === null ? t("statusNever") : practiceDays === 0 ? t("statusToday") : t("statusAgo", { n: practiceDays });
			// 只留结果：本周做了几次、上次几天前。做梦模块没装就不编这两句。
			var statusBits = [];
			if (model.length > 0) statusBits.push(model);
			statusBits.push(keyLine);
			if (dream !== null) statusBits.push(t("statusWeek", { n: tidyState !== null ? count(tidyState.count) : 0 }), lastText);
			var kinds = stats.byKind !== null && typeof stats.byKind === "object" ? stats.byKind : {};
			var calls = count(stats.calls);
			var avgText = calls > 0 ? String(Math.round(count(stats.avgMs))) : "—";
			var lastMs = count(stats.lastMs);

			function kindLabel(key) {
				var failed = key.indexOf(":error") > 0;
				var base = failed ? key.split(":")[0] : key;
				var map = { organise: "kindOrganise", consolidate: "kindConsolidate", converse: "kindConverse" };
				var label = map[base] !== undefined ? t(map[base]) : base;
				return failed ? t("kindError", { kind: label }) : label;
			}
			var kindRows = Object.keys(kinds).map(function (key) {
				var item = kinds[key] !== null && typeof kinds[key] === "object" ? kinds[key] : {};
				return h("div", {
					key: "kind-" + key,
					style: { display: "flex", justifyContent: "space-between", fontSize: 12, color: SOFT, padding: "3px 0" }
				},
					h("span", null, kindLabel(key)),
					h("span", null, count(item.avgMs) + " ms × " + count(item.calls)));
			});

			var scopeRows = scopes.map(function (row, index) {
				var one = row !== null && typeof row === "object" ? row : {};
				var scope = str(one.scope);
				return h("div", {
					key: "scope-" + (scope.length > 0 ? scope : String(index)) + "-" + String(index),
					title: t("scopeCopyTip"),
					onClick: function () { copyScope(index, scope); },
					onMouseEnter: function (event) { rowHover(event, true); },
					onMouseLeave: function (event) { rowHover(event, false); },
					onKeyDown: function (event) {
						try {
							if (event.key !== "Enter" && event.key !== " ") return;
							if (typeof event.preventDefault === "function") event.preventDefault();
							copyScope(index, scope);
						} catch (e) { /* 键盘复制失败不算事 */ }
					},
					tabIndex: 0,
					style: {
						display: "flex", justifyContent: "space-between", fontSize: 12, color: SOFT,
						padding: "6px 8px", cursor: "pointer", outline: "none",
						borderTop: "1px solid " + BORDER, transition: "background 120ms ease"
					}
				},
					h("span", { style: { fontFamily: MONO, color: TEXT } }, scope.length > 0 ? scope : t("none")),
					h("span", null, t("scopeFactsLine", { facts: count(one.facts), entries: count(one.entries) })),
					h("span", { id: COPY_PREFIX + String(index), style: HIDDEN_TEXT }, scope));
			});

			var keyTip = t("keyTipBase")
				+ "\n" + (fromEnv ? t("keyTipEnv") : harness ? t("keyTipHarness") : keySet ? t("keyTipSet", { path: str(panel.keyPath) }) : t("keyTipUnset", { path: str(panel.keyPath) }));
			var statusTip = t("statusTip", { model: model.length > 0 ? model : fallback, fallback: fallback, line: keyLine });

			var header = h("div", { key: "head", style: { display: "flex", alignItems: "center", gap: 10, marginBottom: 6, flexWrap: "wrap" } },
				h(Brain, { size: 24 }),
				h("div", { style: { fontSize: 15, fontWeight: 600, letterSpacing: "0.2px" } }, t("title")),
				infoIcon(t("layersTip")),
				h("div", { key: "spacer", style: { flex: "1 1 0", minWidth: "8px" } }),
				button(t("refresh"), function () { say("info", ""); load(); }, { key: "refresh" }),
				button(run === "tidy" ? t("runningTidy") : t("tidyRun"), function () { runDream("tidy"); }, {
					key: "tidy",
					disabled: dream === null || run !== "" || busy,
					title: dream === null ? t("dreamMissingTip") : t("tidyTip")
				}),
				button(run === "practice" ? t("runningPractice") : t("practiceRun"), function () { runDream("practice"); }, {
					key: "practice",
					disabled: dream === null || run !== "" || busy,
					title: dream === null ? t("dreamMissingTip") : t("practiceTip")
				}));

			var statusRow = h("div", { key: "status", style: { display: "flex", alignItems: "center", gap: 6, marginBottom: 4, flexWrap: "wrap" } },
				h("span", {
					style: {
						display: "inline-flex", alignItems: "center", gap: "5px",
						fontSize: 10, lineHeight: "16px", padding: "0 6px", borderRadius: "6px",
						color: ready ? OK : "var(--dsw-alias-state-warning-primary, #b36b00)",
						border: "1px solid " + (ready ? OK : "var(--dsw-alias-state-warning-primary, #b36b00)")
					}
				},
					h("span", {
						style: {
							display: "block", width: "6px", height: "6px", borderRadius: "3px",
							background: ready ? OK : "var(--dsw-alias-state-warning-primary, #b36b00)"
						}
					}),
					ready ? t("statusReady") : t("statusNotReady")),
				h("span", { style: { fontSize: 11, color: DIM } }, statusBits.join(" · ")),
				infoIcon(statusTip));

			var noteLine = note.text.length > 0
				? h("div", {
					key: "note",
					style: {
						fontSize: 12, marginBottom: 10,
						color: note.kind === "error" ? BAD : note.kind === "ok" ? OK : DIM
					}
				}, note.text)
				: null;

			var modelSection = h(Section, { key: "model", title: t("sectionModel"), tip: t("modelTip", { fallback: fallback }) },
				h(Field, { label: t("labelModel") },
					h("input", {
						value: model,
						onChange: function (event) {
							var value = str(event.target.value);
							setPanel(function (previous) {
								if (previous === null || typeof previous !== "object") return previous;
								var previousConfig = previous.config !== null && typeof previous.config === "object" ? previous.config : {};
								return Object.assign({}, previous, { config: Object.assign({}, previousConfig, { model: value }) });
							});
						},
						onBlur: function () {
							if (model.trim().length === 0) { say("info", ""); load(); return; }
							save({ model: model.trim() });
						},
						onMouseEnter: function (event) { try { if (event.currentTarget.disabled) return; event.currentTarget.style.borderColor = "rgba(127,127,127,0.6)"; } catch (e) {} },
						onMouseLeave: function (event) { try { event.currentTarget.style.borderColor = ""; } catch (e) {} },
						style: {
							padding: "6px 9px", borderRadius: 7, border: "1px solid " + BORDER,
							background: "transparent", color: "inherit", fontSize: 12,
							width: "220px", boxSizing: "border-box", transition: "border-color 120ms ease"
						}
					})),
				h(Field, { label: t("labelThinking") },
					h("select", {
						value: str(config.thinking) || "auto",
						onChange: function (event) { save({ thinking: str(event.target.value) }); },
						onMouseEnter: function (event) { try { event.currentTarget.style.background = HOVER_SOFT; } catch (e) {} },
						onMouseLeave: function (event) { try { event.currentTarget.style.background = "transparent"; } catch (e) {} },
						style: {
							padding: "5px 8px", borderRadius: 7, border: "1px solid " + BORDER,
							background: "transparent", color: "inherit", fontSize: 12, cursor: "pointer",
							transition: "background 120ms ease"
						}
					},
						h("option", { value: "auto" }, t("thinkingAuto")),
						h("option", { value: "enabled" }, t("thinkingEnabled")),
						h("option", { value: "disabled" }, t("thinkingDisabled"))),
					infoIcon(t("thinkingTip"))),
				h(Field, { label: t("labelKey") },
					h("input", {
						type: "password",
						autoComplete: "off",
						value: keyDraft,
						title: keyTip,
						placeholder: keySet ? t("keyPlaceholderSet") : t("keyPlaceholderEmpty"),
						onChange: function (event) { setKeyDraft(str(event.target.value)); },
						onKeyDown: function (event) { if (event.key === "Enter") saveKey(); },
						onMouseEnter: function (event) { try { if (event.currentTarget.disabled) return; event.currentTarget.style.borderColor = "rgba(127,127,127,0.6)"; } catch (e) {} },
						onMouseLeave: function (event) { try { event.currentTarget.style.borderColor = ""; } catch (e) {} },
						style: {
							padding: "6px 9px", borderRadius: 7, border: "1px solid " + BORDER,
							background: "transparent", color: "inherit", fontSize: 12,
							width: "240px", boxSizing: "border-box", transition: "border-color 120ms ease"
						}
					}),
					button(t("save"), function () { saveKey(); }, { key: "key-save" }),
					keySet || fromEnv ? button(t("clear"), function () { clearKey(); }, { key: "key-clear", hover: "rgba(217,74,74,0.12)" }) : null,
					infoIcon(keyTip)));

			var costHeader = h("div", {
				key: "cost-head",
				role: "button",
				tabIndex: 0,
				onClick: function () { setCostOpen(!costOpen); },
				onKeyDown: function (event) {
					try {
						if (event.key !== "Enter" && event.key !== " ") return;
						if (typeof event.preventDefault === "function") event.preventDefault();
						setCostOpen(!costOpen);
					} catch (e) { /* 键盘展开失败不算事 */ }
				},
				onMouseEnter: function (event) { rowHover(event, true); },
				onMouseLeave: function (event) { rowHover(event, false); },
				style: {
					display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap",
					padding: "6px 8px", margin: "0 -8px 4px", borderRadius: 8,
					cursor: "pointer", outline: "none", transition: "background 120ms ease"
				}
			},
				h("span", { style: { fontSize: 10, color: DIM, width: "10px", display: "inline-block" } }, costOpen ? "▾" : "▸"),
				h("span", { style: { fontSize: 13, fontWeight: 600, letterSpacing: "0.2px" } }, t("sectionCost")),
				infoIcon(t("costTip")),
				calls > 0 ? h("span", { style: { marginLeft: "auto", fontSize: 11, color: DIM } }, t("costLast", { ms: lastMs })) : h("span", { style: { marginLeft: "auto" } }),
				h("span", { style: { fontSize: 11, color: DIM } }, t("costCalls", { n: calls })));

			var costSection = h(Section, { key: "cost" },
				costHeader,
				h("div", { style: { display: "flex", alignItems: "baseline", gap: 6, marginTop: 2 } },
					h("span", { style: { fontSize: 22, fontWeight: 600, letterSpacing: "-0.3px" } }, avgText),
					h("span", { style: { fontSize: 12, fontWeight: 400, color: DIM } }, t("avgUnit"))),
				costOpen && kindRows.length > 0 ? h("div", { style: { marginTop: 6 } }, kindRows) : null);

			var scopesSection = h(Section, {
				key: "scopes",
				title: t("sectionScopes"),
				tip: t("scopeTip", { hidden: count(panel.hidden) }),
				right: button(scopesOpen ? t("collapse") : t("expand"), function () { setScopesOpen(!scopesOpen); }, { key: "scopes-toggle", small: true })
			},
				h("div", { style: { fontSize: 12, color: SOFT, marginBottom: 6 } },
					t("scopesLine", {
						scopes: scopes.length, facts: count(panel.facts),
						entries: count(panel.entries), sessions: count(panel.sessions)
					})),
				scopesOpen
					? (scopeRows.length > 0
						? h("div", { style: { border: "1px solid " + BORDER, borderRadius: 8, overflow: "hidden" } }, scopeRows)
						: h("div", { style: { fontSize: 12, color: DIM, padding: "6px 0" } }, t("scopeEmpty")))
					: null);

			var dreamSection = null;
			if (dream === null) {
				dreamSection = h(Section, { key: "dream", title: t("sectionDream"), tip: t("dreamMissingTip") },
					h("div", { style: { fontSize: 12, color: DIM } }, t("dreamMissing")));
			} else {
				var dreamConfig = dream.config !== null && typeof dream.config === "object" ? dream.config : {};
				var tidyConfig = dreamConfig.tidy !== null && typeof dreamConfig.tidy === "object" ? dreamConfig.tidy : {};
				var practiceConfig = dreamConfig.practice !== null && typeof dreamConfig.practice === "object" ? dreamConfig.practice : {};
				var tidyOn = tidyConfig.enabled !== false;
				var practiceOn = practiceConfig.enabled !== false;
				var perWeek = count(tidyConfig.perWeek);
				var everyDays = count(practiceConfig.everyDays);
				var budget = count(practiceConfig.budget);
				var gate = dream.gate !== null && typeof dream.gate === "object" ? dream.gate : null;
				var practiceTipText = t("practiceTip") + (gate !== null && gate.ok === false && practiceOn ? "\n" + t("practiceGateTip", { why: str(gate.why) }) : "");
				var dreamBusy = run !== "" || busy;
				var lessons = asArray(dream.experience).map(function (row, index) {
					var item = row !== null && typeof row === "object" ? row : {};
					return h("div", {
						key: "lesson-" + String(index),
						onMouseEnter: function (event) { rowHover(event, true); },
						onMouseLeave: function (event) { rowHover(event, false); },
						style: { fontSize: 12, color: SOFT, padding: "3px 8px", lineHeight: "1.6", borderRadius: 6, transition: "background 120ms ease" }
					}, "· " + str(item.text));
				});

				dreamSection = h(Section, { key: "dream", title: t("sectionDream") },
					h("div", { style: { display: "flex", gap: 8, alignItems: "center", marginBottom: 8, flexWrap: "wrap" } },
						h("span", { style: { fontSize: 12, color: DIM, minWidth: 64 } }, t("tidyLabel")),
						h(Switch, {
							checked: tidyOn, label: t("tidyLabel"), title: t("tidyTip"),
							disabled: dreamBusy,
							onChange: function (next) { setDream(next ? "tidy=1" : "tidy=0"); }
						}),
						infoIcon(t("tidyTip")),
						h("span", { style: { fontSize: 12, color: DIM, marginLeft: 6 } }, t("perWeek")),
						[1, 2, 3, 4].map(function (n) {
							return button(String(n), function () { setDream("perWeek=" + n); }, {
								key: "pw-" + n,
								small: true,
								primary: perWeek === n,
								pressed: perWeek === n,
								title: t("perWeekTip", { n: n }),
								disabled: dreamBusy || !tidyOn
							});
						}),
						h("span", { style: { fontSize: 11, color: DIM, marginLeft: 4 } }, t("tidyCount", { n: tidyState !== null ? count(tidyState.count) : 0 }))),
					h("div", { style: { display: "flex", gap: 8, alignItems: "center", marginBottom: 8, flexWrap: "wrap" } },
						h("span", { style: { fontSize: 12, color: DIM, minWidth: 64 } }, t("practiceLabel")),
						h(Switch, {
							checked: practiceOn, label: t("practiceLabel"), title: practiceTipText,
							disabled: dreamBusy,
							onChange: function (next) { setDream(next ? "practice=1" : "practice=0"); }
						}),
						infoIcon(practiceTipText),
						h("span", { style: { fontSize: 12, color: DIM, marginLeft: 6 } }, t("every")),
						[7, 10, 14, 30].map(function (n) {
							return button(t("daysUnit", { n: n }), function () { setDream("everyDays=" + n); }, {
								key: "ed-" + n,
								small: true,
								primary: everyDays === n,
								pressed: everyDays === n,
								title: t("daysTip", { n: n }),
								disabled: dreamBusy || !practiceOn
							});
						})),
					h("div", { style: { display: "flex", gap: 10, alignItems: "center", marginBottom: 6, flexWrap: "wrap", minHeight: "20px" } },
						h("span", { style: { fontSize: 12, color: DIM, minWidth: 64 } }, t("nextLabel")),
						h("span", { style: { fontSize: 12 } }, formatNext(practice !== null ? practice.nextAt : 0)),
						h("span", { style: { fontSize: 11, color: DIM, marginLeft: 4 } },
							lang() === "zh" ? t("budget", { wan: Math.round(budget / 10000) }) : t("budget", { k: Math.round(budget / 1000) }))),
					lessons.length > 0
						? h("div", { style: { marginTop: 4 } },
							h("div", { style: { display: "flex", alignItems: "center", gap: 6, marginBottom: 4 } },
								h("span", { style: { fontSize: 12, color: DIM } }, t("lessonsTitle")),
								infoIcon(t("lessonsTip"))),
							lessons)
						: null);
			}

			var chatSection = h(Section, { key: "chat", title: t("sectionChat"), tip: t("chatTip"),
				right: button(t("chatClear"), function () {
					setChat([]);
					setAskingReason(null);
					setReason("");
					setDraft("");
					say("info", "");
				}, { key: "chat-clear", small: true, title: t("chatClearTip") })
			},
				h("div", {
					style: {
						border: "1px solid " + BORDER, borderRadius: 10, background: SURFACE,
						padding: "10px", maxHeight: "260px", overflowY: "auto",
						display: "flex", flexDirection: "column", gap: "8px"
					}
				},
					chat.length === 0
						? h("div", { style: { fontSize: 12, color: DIM } }, t("chatEmpty"))
						: chat.map(function (entry, index) {
							var item = entry !== null && typeof entry === "object" ? entry : {};
							var mine = item.role === "user";
							var isNote = item.role === "note";
							return h("div", {
								key: "chat-" + String(index),
								style: {
									fontSize: 12, lineHeight: "1.6",
									alignSelf: mine ? "flex-end" : "flex-start",
									maxWidth: "86%", padding: "6px 9px", borderRadius: "9px",
									border: "1px solid " + (isNote ? "transparent" : BORDER),
									background: mine ? "rgba(74,125,255,0.14)" : "transparent",
									color: isNote ? DIM : "inherit",
									whiteSpace: "pre-wrap"
								}
							}, str(item.text));
						})),
				askingReason === null
					? h("div", { style: { display: "flex", gap: 8, marginTop: 8 } },
						h("input", {
							value: draft,
							title: t("chatPlaceholder"),
							placeholder: busy ? t("chatBusyPlaceholder") : t("chatPlaceholder"),
							onChange: function (event) { setDraft(str(event.target.value)); },
							onKeyDown: function (event) {
								if (event.key !== "Enter") return;
								var text = draft;
								setDraft("");
								send(text, "");
							},
							disabled: busy,
							onMouseEnter: function (event) { try { if (event.currentTarget.disabled) return; event.currentTarget.style.borderColor = "rgba(127,127,127,0.6)"; } catch (e) {} },
							onMouseLeave: function (event) { try { event.currentTarget.style.borderColor = ""; } catch (e) {} },
							style: {
								flex: "1 1 200px", minWidth: 0, padding: "6px 9px", borderRadius: 7,
								border: "1px solid " + BORDER, background: "transparent", color: "inherit",
								fontSize: 12, boxSizing: "border-box", transition: "border-color 120ms ease"
							}
						}),
						button(t("send"), function () { var text = draft; setDraft(""); send(text, ""); }, {
							key: "chat-send", primary: true, disabled: busy || draft.trim().length === 0
						}))
					: h("div", { style: { display: "flex", gap: 8, marginTop: 8 } },
						h("input", {
							value: reason,
							title: t("chatReasonTip"),
							placeholder: t("chatReasonPlaceholder"),
							onChange: function (event) { setReason(str(event.target.value)); },
							onKeyDown: function (event) { if (event.key === "Enter") submitReason(); },
							disabled: busy,
							onMouseEnter: function (event) { try { if (event.currentTarget.disabled) return; event.currentTarget.style.borderColor = "rgba(127,127,127,0.6)"; } catch (e) {} },
							onMouseLeave: function (event) { try { event.currentTarget.style.borderColor = ""; } catch (e) {} },
							style: {
								flex: "1 1 200px", minWidth: 0, padding: "6px 9px", borderRadius: 7,
								border: "1px solid " + BORDER, background: "transparent", color: "inherit",
								fontSize: 12, boxSizing: "border-box", transition: "border-color 120ms ease"
							}
						}),
						button(t("reasonSubmit"), function () { submitReason(); }, {
							key: "reason-submit", primary: true, disabled: busy || reason.trim().length === 0
						})));

			return h("div", { style: { padding: "4px 2px", maxWidth: 720, color: TEXT, lineHeight: 1.6 } },
				header,
				statusRow,
				noteLine,
				modelSection,
				costSection,
				scopesSection,
				dreamSection,
				chatSection);
		}

		function apply(ctx) {
			try { PLUGIN_CTX = ctx; } catch (e) { /* 没有 ctx 就退回浏览器语言 */ }
			try {
				ctx.slots.inject("conversation.input.left", function () {
					return ctx.slots.register({
						name: "conversation.input.left",
						id: "memory-chip",
						order: 5
					}, MemoryChip);
				});
			} catch (e) { /* 没有这个插槽就没有小徽章 */ }
			function register() {
				return ctx.slots.register({
					name: "settings.section",
					id: "memory",
					order: 97,
					label: function () {
						try { refreshLocale(); return t("title"); } catch (error) { return "Memory"; }
					}
				}, Panel);
			}
			try {
				ctx.slots.inject("settings.section", register);
			} catch (error) {
				try { register(); } catch (e2) { /* 注册不上就只是没有面板 */ }
			}
		}

		exports.apply = apply;
		exports.inject = ["slots"];
		// 给测试用的入口：真实的组件函数、文案字典、以及当前语言下的标题。
		exports.Panel = Panel;
		exports.MemoryChip = MemoryChip;
		exports.MESSAGES = MESSAGES;
		Object.defineProperty(exports, "TITLE", {
			enumerable: true,
			configurable: true,
			get: function () {
				try { refreshLocale(); return t("title"); } catch (error) { return "Memory"; }
			}
		});
		return module.exports;
	}
});
