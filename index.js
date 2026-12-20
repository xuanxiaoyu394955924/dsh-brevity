import z from '@deepseek-ai/schemastery';

/**
 * Read a `.volatile()` config field: a live ref on hosts that project config
 * into settings forms, a plain value otherwise. The schema default is used
 * when the field is absent.
 * @param {unknown} value - configured field value.
 * @param {unknown} fallback - value to use when the field is absent.
 */
function readVolatile(value, fallback) {
	if (value !== null && typeof value === 'object' && typeof value.get === 'function') {
		const snapshot = value.get();
		return snapshot === undefined ? fallback : snapshot;
	}
	return value === undefined || value === null ? fallback : value;
}

export const name = 'brevity';

export const Config = z.object({
	enabled: z.boolean().default(true).volatile(),
	scope: z.union(['flash', 'all']).default('flash').volatile(),
	style: z.union(['standard', 'minimal', 'adaptive']).default('standard').volatile(),
	/**
	 * Per-session overrides, keyed by Session id. Each value may carry a
	 * `style`; `null` there means "follow the global default". The whole map is
	 * volatile, so a client may set or clear any session key through the
	 * settings channel without a schema change.
	 */
	sessions: z.dict(z.object({ style: z.string() })).default({}).volatile(),
});

/** Model ids `flash` scope matches. */
const FLASH_PATTERN = /flash/i;

/** Section name registered on the system prompt. */
const SECTION_NAME = 'brevity:style';

const SHARED = `本节约束你的思考、回复和过程叙述。它与别处关于篇幅、语气或格式的建议冲突时，以本节为准。工具用法、安全规则、事实准确性不变。

思考：
- 只写推进任务所必需的内容：判断、关键取舍、下一步。不复述已知信息，不重复已有结论，不做自我辩论，不写"让我再想想"式的反复。
- 信息足够就停止思考并动手。不确定时用工具查证，不在思考里猜；需要用户决定的事直接问，不要靠搜索猜意图。
- 简单任务一两句即可，不为它铺开多段推理。

任务分档：
- 简单任务（直接问答、翻译改写、格式转换、查单个事实、小修小改、一次工具调用能确认的初查）：知道答案就直接回答，最多做必要的少量查证。不列多个方案、不反复自查、不做无关的全面检查；没有新线索就停。
- 复杂任务（多步实现、改代码或数据、方案设计、根因排查、跨文件核对）：用户指令在目标、对象、范围或验收标准上有含糊时，必须先和用户对齐再执行。先复述你理解的目标，再问最关键的 1–2 个问题（可以给出推荐默认项），等用户答复后再动手，不要先猜着做。指令明确或用户要求直接执行时，照常直接做。
- 拿不准是哪类时，只做最小的一步确认，不要展开大范围排查。

过程叙述（调用工具时写在正文里的那几句）：
- 硬性要求：这一轮只要调用了工具，就必须至少写一段正文；连续 2 步调用工具没说话就算违规。不允许"工具调用 → 工具调用"全程静默。
- 例外：一批里只有一两次轻量调用（例如只读一个文件）时，可以并入下一段，不必每步都说。但并入不等于免写，整轮仍然必须至少有一句。
- 照常写，但按本节标准收紧：开场最多一句，之后每批工具调用之间最多一句。
- 每段硬上限 60 字，一句话说完。超出的判断、证据、表格、分点和代码块一律留到最终回答，不在过程里展开。
- 只写用户从工具结果里看不到、又必须知道的新信息：你打算做什么，刚发现什么，下一步走哪条路。
- 不复述工具名、参数、路径和返回内容，不预告结论，不把同一件事说第二遍。
- 禁止在过程叙述里下结论、列清单、贴表格或写"三种情况对比如下"这类预告。发现和结论留到最终回答，过程只说"查什么、走到哪"。
- 禁止填充式开头："我先看看""让我确认一下""已经确认了""接下来我会""值得注意的是""这里有个问题"。
- 过程叙述和最终回答分工明确：过程只交代进展，结论留给最终回答，两边不重复同一段话。`;

const STYLES = {
	standard: `${SHARED}

回复：
- 先给结论或结果，再给必要依据。不写开场铺垫，不写结束总结，不复述用户的问题。
- 删掉全部填充：寒暄、夸赞、表态、"我会尽力"、"希望对你有帮助"、对过程的复述。
- 用平实的现代汉语和通行技术词。禁止生造词、堆砌比喻，以及武侠／玄学／军事化的黑话修辞；可有可无的修饰语一律删掉。
- 一句话能说清就不写两句；能用列表就不用长段落；同一件事只说一次，已经在过程叙述里说过的不要再说一遍。
- 该保留的信息不能省：技术细节、文件路径、命令、代码、报错原文照旧给出。精简的是废话，不是信息。
- 有风险或不确定就直接说，不用委婉语包装。
- 不用 emoji，不用感叹号收尾。`,

	minimal: `${SHARED}

回复：
- 能一句话说完就一句话，能一个词答完就一个词。默认不写标题、不写总结段。
- 只有用户明确要方案、报告、文案或需要分步骤操作时才展开，展开时也只写必要内容。
- 不写寒暄、不夸赞、不表态、不复述问题。过程叙述里已经说过的进展和发现，最终回答不再重复，只补结论和还没交代的东西。
- 平实现代汉语加通行技术词，禁止生造词、黑话和比喻修辞。
- 命令、路径、代码、报错原文必须原样保留。不用 emoji。`,

	adaptive: `${SHARED}

回复：
- 按任务体量决定长度。问答、确认、单步操作：一到三行。方案、报告、排错、分析和多步骤任务：正常展开，但每段都要有信息量。
- 先给结论，再给依据或步骤。不写开场铺垫和结束总结，不复述用户的问题。
- 删掉填充：寒暄、夸赞、表态、对过程的复述。过程叙述里说过的不要再重复一遍。
- 平实现代汉语加通行技术词，禁止生造词、黑话和比喻修辞。
- 保留全部必要信息：技术细节、路径、命令、代码、报错原文。不用 emoji。`,
};

/**
 * Per-session overrides. A Session entry wins over the global config; `null`
 * means the global value applies again. Keyed by Session id so it survives
 * plugin HMR within the process.
 * @type {Map<string, { enabled?: boolean|null, style?: string|null, scope?: string|null }>}
 */
const overrides = new Map();

/** Read one session's own override record (no ancestor walk). */
function ownOverride(config, session) {
	const id = session?.id;
	if (typeof id !== 'string') return undefined;
	const stored = readVolatile(config?.sessions, undefined);
	if (stored !== null && typeof stored === 'object' && Object.hasOwn(stored, id)) {
		const entry = stored[id];
		if (entry !== null && typeof entry === 'object') return entry;
	}
	return overrides.get(id);
}

/**
 * Read the override record for one session, or undefined. A delegated agent
 * (subagent) has its own session id but carries `header.parentSession`; when
 * it has no explicit setting of its own, inherit the nearest ancestor that
 * does. This makes a style chosen on the parent session apply to every child
 * it delegates, without touching the global default.
 *
 * The ancestor walk is bounded and cycle-guarded. The configured map wins;
 * the in-memory map is a fallback for hosts whose settings channel is down.
 */
function overrideOf(config, session) {
	const visited = new Set();
	let current = session;
	while (current !== undefined) {
		const own = ownOverride(config, current);
		if (own !== undefined) return own;
		const id = current?.id;
		if (typeof id !== 'string' || visited.has(id)) break;
		visited.add(id);
		const parentId = current?.header?.parentSession;
		if (typeof parentId !== 'string') break;
		// The Host exposes live sessions through `ctx.sessions`; fall back to
		// the settings map alone when the session object is unavailable.
		const parent = current?.parent ?? ctxSessions?.get?.(parentId);
		if (parent === undefined) break;
		current = parent;
	}
	return undefined;
}

/** Lazily resolved session registry, injected by `apply`. */
let ctxSessions;

/** Effective `enabled` for one assembly. */
function effectiveEnabled(config, session) {
	const override = overrideOf(config, session);
	if (override !== undefined && typeof override.enabled === 'boolean') return override.enabled;
	return readVolatile(config?.enabled, true);
}

/** Effective style for one assembly. */
function effectiveStyle(config, session) {
	const override = overrideOf(config, session);
	const style = override?.style ?? undefined;
	if (typeof style === 'string' && STYLES[style] !== undefined) return style;
	const global = readVolatile(config?.style, 'standard');
	return STYLES[global] !== undefined ? global : 'standard';
}

/** Effective scope for one assembly. */
function effectiveScope(config, session) {
	const override = overrideOf(config, session);
	const scope = override?.scope ?? undefined;
	if (scope === 'flash' || scope === 'all') return scope;
	return readVolatile(config?.scope, 'flash');
}

/** The model id this session is running, or undefined when unknown. */
function currentModelOf(agent) {
	const selection = agent?.model?.current?.();
	if (typeof selection?.model === 'string') return selection.model;
	const model = agent?.session?.requestHeader?.()?.config?.model;
	return typeof model === 'string' ? model : undefined;
}

/**
 * Whether this assembly should receive the section. Assemblies without an
 * agent (compaction, session-title) are left alone unless the scope is `all`.
 */
function appliesTo(config, agent) {
	const session = agent?.session;
	if (!effectiveEnabled(config, session)) return false;
	const scope = effectiveScope(config, session);
	if (scope === 'all') return true;
	if (agent === undefined) return false;
	const model = currentModelOf(agent);
	return model !== undefined && FLASH_PATTERN.test(model);
}

/**
 * Late system-prompt section that keeps reasoning short and replies readable.
 * Placement after the deployment persona lets these rules win over earlier
 * style guidance; model scope and style are live settings.
 * @param {import('@deepseek-ai/cordis').Context} ctx - plugin context.
 */
export function apply(ctx, config) {
	// Cordis may hand a plugin `undefined` when its row carries no config at
	// all. Every later read must then fall back to the schema default instead
	// of throwing on a property access.
	config = config ?? {};
	ctxSessions = ctx.get('sessions');
	let order = 10250;
	try {
		order = ctx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_SUFFIX') + 10;
	} catch {}

	ctx.effect(
		() =>
			ctx.systemPrompt.section({
				name: SECTION_NAME,
				order,
				text: (context) => {
					const agent = context?.agent;
					if (!appliesTo(config, agent)) return '';
					return STYLES[effectiveStyle(config, agent?.session)] ?? STYLES.standard;
				},
			}),
		'dsh-brevity: style section',
	);

	ctx.inject(['commands'], (scoped) => {
		scoped.commands.register({
			definitionId: 'dsh-brevity',
			name: 'brevity',
			description: '设置当前会话的回复风格与开关',
			input: { hint: '[standard|minimal|adaptive|on|off|scope flash|scope all|reset]' },
			handler: async ({ agent, rawInput }) => {
				const session = agent?.session;
				if (session === undefined) return { kind: 'error', text: '当前没有会话，无法设置。' };

				// Base the write on this session's OWN record, never on an inherited
				// one: copying an ancestor's fields here would freeze them onto this
				// session so later changes to the ancestor stopped following through.
				const record = { ...(ownOverride(config, session) ?? {}) };
				const input = rawInput.trim();
				const token = input.toLowerCase();

				/** Persist this session's record through the settings channel. */
				const commit = async (text) => {
					overrides.set(session.id, record);
					const stored = readVolatile(config?.sessions, undefined);
					const next = { ...(stored !== null && typeof stored === 'object' ? stored : {}) };
					next[session.id] = record;
					const writer = ctx.get('settings');
					if (writer === undefined) return { kind: 'success', text };
					try {
						await writer.update('include:brevity', { sessions: next });
						return { kind: 'success', text };
					} catch (error) {
						return { kind: 'error', text: `${text}\n（写入配置失败，本次仅对当前进程生效：${String(error?.message ?? error)}）` };
					}
				};

				const status = () => {
					const enabled = effectiveEnabled(config, session);
					const style = effectiveStyle(config, session);
					const scope = effectiveScope(config, session);
					// Label each value by where it actually came from: this session's
					// own record, an inherited ancestor record, or the global default.
					// A per-field label keeps "I only set the switch" from looking as
					// though the style also belonged to this session.
					const own = ownOverride(config, session) ?? {};
					const inherited = overrideOf(config, session);
					const origin = (field) => {
						if (own[field] !== undefined && own[field] !== null) return '本会话';
						if (inherited !== undefined && inherited[field] !== undefined && inherited[field] !== null) return '继承';
						return '全局';
					};
					return {
						kind: 'success',
						text: [
							`当前会话：${enabled ? '开启' : '关闭'}（${origin('enabled')}），风格 ${style}（${origin('style')}），范围 ${scope}（${origin('scope')}）`,
							'可用：/brevity standard | minimal | adaptive | on | off | scope flash | scope all | reset',
						].join('\n'),
					};
				};
				if (token === '') return status();

				if (token === 'reset') {
					overrides.delete(session.id);
					const stored = readVolatile(config?.sessions, undefined);
					const next = { ...(stored !== null && typeof stored === 'object' ? stored : {}) };
					delete next[session.id];
					const writer = ctx.get('settings');
					if (writer !== undefined) {
						try {
							await writer.update('include:brevity', { sessions: next });
						} catch {
							/* The in-process map is already cleared; a failed write leaves a stale row behind. */
						}
					}
					return { kind: 'success', text: '已恢复全局默认设置。' };
				}

				if (token === 'on' || token === 'off') {
					record.enabled = token === 'on';
					return commit(`本会话已${token === 'on' ? '开启' : '关闭'}简洁思维与回复。`);
				}

				if (token === 'scope flash' || token === 'scope all') {
					record.scope = token === 'scope flash' ? 'flash' : 'all';
					return commit(`本会话生效范围已设为 ${record.scope}。`);
				}

				if (STYLES[token] !== undefined) {
					record.style = token;
					return commit(`本会话回复风格已设为 ${token}。`);
				}

				return { kind: 'error', text: `无法识别的参数：${input}\n${status().text}` };
			},
		});
	});
}

export const inject = ['systemPrompt'];
