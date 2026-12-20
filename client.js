window.__ModuleLoader__.load({
	id: 'dsh-brevity',
	factory(require) {
		const React = require('react');
		const h = React.createElement;

		/** Settings namespace this bundle's config entry is served under. */
		const BUNDLE_KEY = 'dsh-brevity';
		/** Settings namespace of the Host plugin entry this bundle installs. */
		const SETTINGS_NS = 'include:brevity';

		/** The `configForms` service, captured by `apply` for the rendered component. */
		let formsService;
		/** Settings namespace actually served for this plugin, resolved at runtime. */
		let activeNs;

		/**
		 * Resolve the namespace this plugin's config is served under. The
		 * settings directory is NOT guaranteed to be populated when the client
		 * half mounts (a fresh Host start serves it later), so this must run on
		 * every render instead of once at startup. Falls back to the last known
		 * good value, then to the conventional id.
		 */
		function currentNs() {
			const served = formsService?.describe?.()?.getSnapshot?.()?.view?.namespaces;
			if (Array.isArray(served)) {
				const match = served.find((row) => row.ns === SETTINGS_NS)
					?? served.find((row) => typeof row.ns === 'string' && row.ns.includes('brevity'));
				if (match?.ns) {
					activeNs = match.ns;
					return match.ns;
				}
			}
			return activeNs ?? SETTINGS_NS;
		}

		/** Get the config form controller for this plugin, if the service is up. */
		function currentForm() {
			if (formsService === undefined || typeof formsService.get !== 'function') return undefined;
			try {
				return formsService.get(currentNs());
			} catch {
				return undefined;
			}
		}

		const STYLES = [
			['standard', '标准', '去冗余、去黑话，结论先行，保留必要说明。'],
			['minimal', '极简', '能一句说完就一句，只在明确要方案或报告时展开。'],
			['adaptive', '自适应', '简单任务一到三行，复杂任务正常展开。'],
		];

		const cardStyle = { display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '720px' };
		const rowStyle = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px' };
		const labelStyle = { display: 'flex', flexDirection: 'column', gap: '3px' };
		const titleStyle = { fontSize: '13px', lineHeight: '20px' };
		const hintStyle = { fontSize: '12px', lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)' };
		const groupStyle = { display: 'flex', gap: '6px', flexWrap: 'wrap' };

		function optionStyle(active, disabled) {
			return {
				font: 'inherit',
				fontSize: '12px',
				lineHeight: '18px',
				cursor: disabled ? 'default' : 'pointer',
				padding: '5px 12px',
				borderRadius: '8px',
				border: '0.5px solid var(--dsw-alias-border-l3)',
				background: active ? 'var(--dsw-alias-bg-layer-1)' : 'transparent',
				color: active ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-tertiary)',
				fontWeight: active ? 600 : 400,
				opacity: disabled ? 0.6 : 1,
			};
		}

		function switchStyle(checked, disabled) {
			return {
				position: 'relative',
				width: '36px',
				height: '20px',
				flex: '0 0 auto',
				borderRadius: '10px',
				border: 'none',
				cursor: disabled ? 'default' : 'pointer',
				padding: 0,
				background: checked
					? 'var(--dsw-alias-state-business-primary)'
					: 'var(--dsw-alias-border-l3)',
				opacity: disabled ? 0.6 : 1,
			};
		}

		function thumbStyle(checked) {
			return {
				position: 'absolute',
				top: '2px',
				left: checked ? '18px' : '2px',
				width: '16px',
				height: '16px',
				borderRadius: '50%',
				background: '#fff',
				transition: 'left 120ms',
			};
		}

		function ChoiceGroup({ entries, current, onPick, disabled }) {
			return h(
				'div',
				{ style: groupStyle },
				entries.map(([id, label]) =>
					h(
						'button',
						{
							key: id,
							type: 'button',
							'aria-pressed': id === current,
							disabled,
							style: optionStyle(id === current, disabled),
							onClick: () => {
								if (!disabled && id !== current) onPick(id);
							},
						},
						label,
					),
				),
			);
		}

		/**
		 * Configuration form for this bundle's row on the Plugins page.
		 * The Host page passes the ready `form` for this entry; writes go
		 * straight through its mutation face.
		 */
		function BrevitySettings(props) {
			const form =
				props.form ??
				props.hooks?.form ??
				currentForm();
			const subscribe = React.useCallback(
				(listener) => (form === undefined ? () => {} : form.subscribe(listener)),
				[form],
			);
			const read = React.useCallback(
				() => form?.getSnapshot(),
				[form],
			);
			const snapshot = React.useSyncExternalStore(subscribe, read, read);

			if (form === undefined) {
				const served = formsService?.describe?.()?.getSnapshot?.()?.view?.namespaces ?? [];
				return h(
					'div',
					{ style: cardStyle },
					h('p', { style: hintStyle }, `未找到本插件的配置命名空间（期望 ${activeNs ?? SETTINGS_NS}）。`),
					h(
						'p',
						{ style: hintStyle },
						`宿主当前提供的命名空间：${served.map((row) => row.ns).join(', ') || '（无）'}`,
					),
				);
			}

			const value = snapshot?.value ?? {};
			const writable = snapshot?.writable !== false && snapshot?.status === 'ready';

			const write = React.useCallback(
				(field, next) => {
					form.mutate([{ op: 'set', path: [field], value: next }], snapshot?.revision);
				},
				[form, snapshot?.revision],
			);

			if (snapshot?.status === 'unavailable') {
				return h('p', { style: hintStyle }, '本插件的配置暂不可用。');
			}
			if (snapshot?.status !== 'ready') {
				return h('p', { style: hintStyle }, '正在读取配置…');
			}

			const enabled = value.enabled !== false;
			const scope = value.scope ?? 'flash';
			const style = value.style ?? 'standard';

			return h(
				'div',
				{ style: cardStyle },
				h(
					'div',
					{ style: rowStyle },
					h(
						'div',
						{ style: labelStyle },
						h('span', { style: titleStyle }, '启用简洁思维与回复'),
						h('span', { style: hintStyle }, '关闭后立即恢复原有的思考与回复风格。'),
					),
					h(
						'button',
						{
							type: 'button',
							role: 'switch',
							'aria-checked': enabled,
							'aria-label': '启用简洁思维与回复',
							disabled: !writable,
							style: switchStyle(enabled, !writable),
							onClick: () => write('enabled', !enabled),
						},
						h('span', { style: thumbStyle(enabled) }),
					),
				),
				h(
					'div',
					{ style: rowStyle },
					h(
						'div',
						{ style: labelStyle },
						h('span', { style: titleStyle }, '生效范围'),
						h('span', { style: hintStyle }, '默认只对模型 ID 含 flash 的生效，不影响其他模型。'),
					),
					h(ChoiceGroup, {
						entries: [
							['flash', '仅 flash'],
							['all', '全部模型'],
						],
						current: scope,
						onPick: (next) => write('scope', next),
						disabled: !writable,
					}),
				),
				h(
					'div',
					{ style: labelStyle },
					h('span', { style: titleStyle }, '回复风格'),
					h('div', { style: { marginTop: '4px' } }, h(ChoiceGroup, {
						entries: STYLES.map(([id, name]) => [id, name]),
						current: style,
						onPick: (next) => write('style', next),
						disabled: !writable,
					})),
					h(
						'span',
						{ style: hintStyle },
						STYLES.find(([id]) => id === style)?.[2] ?? '',
					),
				),
			);
		}

		/** Compact per-session style switch living in the composer tool row. */
		function SessionStyleControl(props) {
			// A Host restart may serve the settings directory after this component
			// first mounts. Re-resolve on a short timer until the form is ready,
			// instead of returning null forever on the first miss.
			const [tick, setTick] = React.useState(0);
			const form = currentForm();
			const subscribe = React.useCallback(
				(listener) => (form === undefined ? () => {} : form.subscribe(listener)),
				[form],
			);
			const read = React.useCallback(() => form?.getSnapshot(), [form]);
			const snapshot = React.useSyncExternalStore(subscribe, read, read);
			const ready = form !== undefined && snapshot?.status === 'ready';

			React.useEffect(() => {
				if (ready) return undefined;
				const timer = setTimeout(() => setTick((value) => value + 1), 800);
				return () => clearTimeout(timer);
			}, [ready, tick]);

			if (!ready) {
				// Keep a visible placeholder so the control never silently vanishes.
				return h(
					'span',
					{
						title: '正在连接插件配置…',
						style: {
							fontSize: '12px',
							lineHeight: '18px',
							padding: '2px 8px',
							borderRadius: '6px',
							border: '0.5px solid var(--dsw-alias-border-l3)',
							color: 'var(--dsw-alias-label-tertiary)',
						},
					},
					'风格 …',
				);
			}

			const value = snapshot.value ?? {};
			const sessionId = typeof props.sessionId === 'string' ? props.sessionId : undefined;
			const stored = value.sessions;
			const record = sessionId !== undefined && stored !== null && typeof stored === 'object'
				? stored?.[sessionId]
				: undefined;
			const globalStyle = STYLES.find(([id]) => id === (value.style ?? 'standard'))?.[1] ?? '标准';
			const own = typeof record?.style === 'string' && STYLES.some(([id]) => id === record.style);
			const ownLabel = own ? STYLES.find(([id]) => id === record.style)[1] : undefined;

			const pick = (next) => {
				// Without a session id there is nothing to key the override by, so
				// writing would only create a junk `undefined` entry.
				if (sessionId === undefined) return;
				const base = stored !== null && typeof stored === 'object' ? stored : {};
				const row = { ...(record ?? {}) };
				if (next === null) delete row.style;
				else row.style = next;
				const sessions = { ...base };
				if (Object.keys(row).length === 0) delete sessions[sessionId];
				else sessions[sessionId] = row;
				form.mutate([{ op: 'set', path: ['sessions'], value: sessions }], snapshot.revision);
			};

			// The select's value: `''` means "follow the global default".
			const selected = own ? record.style : '';

			return h(
				'label',
				{
					title: own
					? `本会话单独使用「${ownLabel}」，点击可改回跟随全局`
					: `本会话跟随全局设置（${globalStyle}），点击可单独指定`,
					style: {
						display: 'inline-flex',
						alignItems: 'center',
						gap: '2px',
						fontSize: '12px',
						lineHeight: '18px',
						cursor: 'pointer',
						padding: '2px 4px 2px 6px',
						maxWidth: '132px',
						borderRadius: '6px',
						border: '0.5px solid '
							+ (own ? 'var(--dsw-alias-state-business-primary)' : 'var(--dsw-alias-border-l3)'),
						background: own ? 'var(--dsw-alias-bg-layer-1)' : 'transparent',
						color: own ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-tertiary)',
					},
				},
				h('span', { style: { whiteSpace: 'nowrap' } }, '风格'),
				h(
					'select',
					{
						value: selected,
						'aria-label': '本会话回复风格',
						disabled: sessionId === undefined,
						onChange: (event) => pick(event.target.value === '' ? null : event.target.value),
						style: {
							font: 'inherit',
							fontSize: '12px',
							lineHeight: '18px',
							maxWidth: '100px',
							overflow: 'hidden',
							textOverflow: 'ellipsis',
							cursor: sessionId === undefined ? 'default' : 'pointer',
							border: 'none',
							background: 'transparent',
							color: 'inherit',
							outline: 'none',
							padding: '0 2px',
						},
					},
					h('option', { value: '' }, `全局·${globalStyle}`),
					STYLES.map(([id, name]) => h('option', { key: id, value: id }, name)),
				),
			);
		}

		return {
			inject: ['slots', 'locale'],
			apply(ctx) {
				// Register the per-session control immediately. It must NOT wait
				// for `configForms`: on a Host restart that service's namespace
				// directory arrives late, and gating the slot on it made the
				// control disappear until a manual reinstall. The component
				// itself resolves the form lazily and retries.
				ctx.slots.inject('conversation.input.left', () =>
					ctx.slots.register(
						{ name: 'conversation.input.left', id: 'brevity-session-style', order: 20 },
						SessionStyleControl,
					),
				);

				ctx.inject(['configForms'], (scoped) => {
					const forms = scoped.configForms;
					if (forms === undefined || typeof forms.get !== 'function') return;
					formsService = forms;
					currentNs();

					scoped.slots.inject('plugins.bundle.config', () =>
						scoped.slots.register(
							{
								name: 'plugins.bundle.config',
								key: BUNDLE_KEY,
								inject: () => {
									currentNs();
									return { hooks: { form: currentForm() } };
								},
							},
							BrevitySettings,
						),
					);
				});
			},
		};
	},
});
