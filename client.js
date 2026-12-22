// dsh-dafeiyu · 设置页（Client 半）
//
// 挂在「设置 → 记忆」那一栏。分两层：
// - 一级是每个库一张卡片，点进去改这个库自己的独处和整理节奏；
// - 另一张卡片是「所有库共用」：库列表、关键词、自动把记忆带进来、隔多久校权重。
// 数据从 Host 的 /dafeiyu/config 来，不碰别的插件的东西。

window.__ModuleLoader__.load({
  id: 'dsh-dafeiyu',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const label = { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', marginBottom: 6 }
    const input = {
      width: '100%',
      boxSizing: 'border-box',
      padding: '7px 10px',
      borderRadius: 8,
      border: '1px solid var(--dsw-alias-border-l1)',
      background: 'var(--dsw-alias-bg-layer-1)',
      color: 'var(--dsw-alias-label-primary)',
      fontSize: 13,
      fontFamily: 'inherit',
      outline: 'none',
    }
    const row = { display: 'flex', flexDirection: 'column', marginBottom: 18 }
    const hint = { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', marginTop: 6, lineHeight: 1.5 }
    const sectionTitle = {
      fontSize: 13,
      fontWeight: 600,
      color: 'var(--dsw-alias-label-primary)',
      margin: '0 0 6px',
    }
    const cardBox = {
      display: 'block',
      width: '100%',
      boxSizing: 'border-box',
      textAlign: 'left',
      padding: '14px 16px',
      marginBottom: 12,
      borderRadius: 12,
      border: '1px solid var(--dsw-alias-border-l1)',
      background: 'var(--dsw-alias-bg-layer-1)',
      color: 'inherit',
      font: 'inherit',
      cursor: 'pointer',
    }
    const cardSub = { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', marginTop: 4, wordBreak: 'break-all' }
    const cardSummary = { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', marginTop: 8 }

    function Field(props) {
      return h(
        'div',
        { style: row },
        h('span', { style: label }, props.title),
        props.children,
        props.hint ? h('span', { style: hint }, props.hint) : null,
      )
    }

    function Switch(props) {
      return h(
        'button',
        {
          type: 'button',
          role: 'switch',
          'aria-checked': props.checked ? 'true' : 'false',
          onClick: () => props.onChange(!props.checked),
          style: {
            alignSelf: 'flex-start',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '5px 12px 5px 8px',
            borderRadius: 999,
            border: '1px solid var(--dsw-alias-border-l1)',
            background: props.checked ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-bg-layer-2)',
            color: props.checked ? '#fff' : 'var(--dsw-alias-label-primary)',
            fontSize: 12,
            cursor: 'pointer',
          },
        },
        h('span', {
          style: {
            display: 'inline-block',
            width: 10,
            height: 10,
            borderRadius: 999,
            background: props.checked ? '#fff' : 'var(--dsw-alias-state-idle-primary)',
          },
        }),
        props.checked ? '开着' : '关着',
      )
    }

    function Card(props) {
      return h(
        'button',
        { type: 'button', onClick: props.onClick, style: cardBox },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' } },
          h('span', { style: { fontSize: 14, fontWeight: 600 } }, props.title),
          props.badge ? h('span', { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' } }, props.badge) : null,
        ),
        h('div', { style: cardSub }, props.sub),
        props.summary ? h('div', { style: cardSummary }, props.summary) : null,
      )
    }

    function Back(props) {
      return h(
        'button',
        {
          type: 'button',
          onClick: props.onClick,
          style: {
            padding: '4px 10px',
            marginBottom: 14,
            borderRadius: 8,
            border: '1px solid var(--dsw-alias-border-l1)',
            background: 'transparent',
            color: 'var(--dsw-alias-label-secondary)',
            fontSize: 12,
            cursor: 'pointer',
          },
        },
        '← 返回',
      )
    }

    const storesToText = (list) =>
      (Array.isArray(list) ? list : [])
        .map((s) => {
          const words = Array.isArray(s.words) ? s.words : s.name ? [s.name] : []
          return `${words.map((w) => '#' + w).join(';')} = ${s.dir || ''}`
        })
        .join('\n')

    const parseStores = (text) =>
      String(text || '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const i = line.indexOf('=')
          if (i < 0) return null
          const words = line
            .slice(0, i)
            .split(/[;；]/)
            .map((w) => w.trim().replace(/^#/, ''))
            .filter(Boolean)
          const dir = line.slice(i + 1).trim()
          return words.length && dir ? { words, dir } : null
        })
        .filter(Boolean)

    const soloSummary = (s) => {
      if (!s || s.solo === false) return '独处：关着'
      return `独处：安静 ${s.soloIdleMinutes} 分钟醒 · 隔 ${s.soloGapMinutes} 分钟 · 一天最多 ${s.soloMaxPerDay} 次`
    }
    const tidySummary = (s) => {
      if (!s || s.tidyHint === false) return '整理提醒：关'
      return `整理提醒：${s.tidyHours} 小时没整理就提一句`
    }

    function Page() {
      const [data, setData] = React.useState(null)
      const [page, setPage] = React.useState('list') // list | store | global
      const [activeId, setActiveId] = React.useState('')
      const [draft, setDraft] = React.useState({})
      const [storesText, setStoresText] = React.useState('')
      const [newName, setNewName] = React.useState('')
      const [creating, setCreating] = React.useState(false)
      const [error, setError] = React.useState('')
      const [saved, setSaved] = React.useState('')
      const [busy, setBusy] = React.useState(false)

      const applyData = (d) => {
        setData({ config: d.config, stores: d.stores || [], configPath: d.configPath || '', store: d.store || '' })
        setStoresText(storesToText(d.config?.stores))
      }

      React.useEffect(() => {
        let alive = true
        fetch('/dafeiyu/config', { headers: { accept: 'application/json' } })
          .then(async (r) => {
            const text = await r.text()
            if (!text) throw new Error(`接口没回话（HTTP ${r.status}）`)
            let d
            try {
              d = JSON.parse(text)
            } catch {
              throw new Error(`接口回的不是 JSON（HTTP ${r.status}）`)
            }
            if (!d || !d.ok) throw new Error((d && d.error) || '读不到配置')
            return d
          })
          .then((d) => {
            if (!alive) return
            applyData(d)
          })
          .catch((e) => alive && setError(String((e && e.message) || e)))
        return () => {
          alive = false
        }
      }, [])

      const post = async (body) => {
        const r = await fetch('/dafeiyu/config', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
        const text = await r.text()
        if (!text) throw new Error(`接口没回话（HTTP ${r.status}）`)
        let d
        try {
          d = JSON.parse(text)
        } catch {
          throw new Error(`接口回的不是 JSON（HTTP ${r.status}）`)
        }
        if (!d || !d.ok) throw new Error((d && d.error) || '保存失败')
        return d
      }

      const runSave = async (fn, done) => {
        setBusy(true)
        setError('')
        setSaved('')
        try {
          const d = await fn()
          applyData(d)
          setSaved(done || '存好了')
          return true
        } catch (e) {
          setError(String((e && e.message) || e))
          return false
        } finally {
          setBusy(false)
        }
      }

      // ---- 列表 -------------------------------------------------------------

      const openStore = (s) => {
        setActiveId(s.id)
        setDraft({ ...(s.settings || {}) })
        setPage('store')
        setSaved('')
        setError('')
      }
      const openGlobal = () => {
        setDraft({ ...(data.config || {}) })
        setPage('global')
        setSaved('')
        setError('')
      }
      const back = () => {
        setPage('list')
        setSaved('')
        setError('')
      }

      const listView = () => {
        const stores = (data && data.stores) || []
        return h(
          'div',
          null,
          h('h2', { style: { fontSize: 16, margin: '0 0 4px' } }, '大肥鱼的记忆'),
          h(
            'p',
            { style: { ...hint, marginTop: 0, marginBottom: 22 } },
            '每个库有自己的独处和整理节奏，点进去改；其余的设置所有库共用。',
          ),
          ...stores.map((s) =>
            h(Card, {
              key: s.id || s.dir,
              title: s.words.map((w) => '#' + w).join(' / '),
              badge: s.name || '',
              sub: `${s.id || '（这个目录里读不到库）'} · ${s.dir}`,
              summary: `${soloSummary(s.settings)} · ${tidySummary(s.settings)}`,
              onClick: () => openStore(s),
            }),
          ),
          h(Card, {
            key: '__global__',
            title: '所有库共用',
            sub: '库列表、关键词、自动把记忆带进来、隔多久算隔了很久',
            summary: `${stores.length} 个库 · 这一层不按库分`,
            onClick: openGlobal,
          }),
          h('p', { style: { ...hint, marginTop: 8 } }, data.configPath ? `设置存在 ${data.configPath}，不跟插件包一起更新。` : ''),
          error ? h('p', { style: { ...hint, color: 'var(--dsw-alias-state-error-primary)' } }, error) : null,
          saved ? h('p', { style: { ...hint, color: 'var(--dsw-alias-state-success-primary)' } }, saved) : null,
        )
      }

      // ---- 某个库 -----------------------------------------------------------

      const storeView = () => {
        const s = ((data && data.stores) || []).find((x) => x.id === activeId) || { words: [], dir: '', settings: {} }
        const set = (k) => (v) => setDraft((d) => ({ ...d, [k]: v }))
        const num = (k) => (e) => setDraft((d) => ({ ...d, [k]: Number(e.target.value) }))
        const saveStore = () =>
          runSave(() => post({ storeId: activeId, settings: draft }), '存好了')
        const resetStore = () =>
          runSave(() => post({ storeId: activeId, settings: null }), '恢复成共用值了')
        return h(
          'div',
          null,
          h(Back, { onClick: back }),
          h('h2', { style: { fontSize: 16, margin: '0 0 4px' } }, s.words.map((w) => '#' + w).join(' / ')),
          h('p', { style: { ...hint, marginTop: 0, marginBottom: 20 } }, `${s.id || ''} · ${s.dir}`),
          h('p', { style: { ...hint, marginTop: 0, marginBottom: 20 } }, '这是这个库自己的节奏；没改过的项跟着共用值走。'),

          h(Field, { title: '独处' }, h(Switch, { checked: draft.solo !== false, onChange: set('solo') })),
          h(
            Field,
            { title: '没人说话多久之后可以醒（分钟）' },
            h('input', { style: input, type: 'number', min: 1, value: draft.soloIdleMinutes, onChange: num('soloIdleMinutes') }),
          ),
          h(
            Field,
            { title: '两次独处至少隔（分钟）', hint: '从上次独处结束算。' },
            h('input', { style: input, type: 'number', min: 1, value: draft.soloGapMinutes, onChange: num('soloGapMinutes') }),
          ),
          h(
            Field,
            { title: '一天最多独处几次' },
            h('input', { style: input, type: 'number', min: 1, value: draft.soloMaxPerDay, onChange: num('soloMaxPerDay') }),
          ),
          h(
            Field,
            { title: '整理提醒', hint: '隔久了，醒来那段话里提一句「距上次整理多久」。只是提醒，不派活。' },
            h(Switch, { checked: draft.tidyHint !== false, onChange: set('tidyHint') }),
          ),
          h(
            Field,
            { title: '多久没整理算「久了」（小时）', hint: '按这个库上次真的动过 tidy 算。' },
            h('input', { style: input, type: 'number', min: 1, value: draft.tidyHours, onChange: num('tidyHours') }),
          ),

          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 12, marginTop: 6, flexWrap: 'wrap' } },
            h(
              'button',
              {
                type: 'button',
                onClick: saveStore,
                disabled: busy,
                style: {
                  padding: '7px 16px',
                  borderRadius: 8,
                  border: 'none',
                  background: 'var(--dsw-alias-brand-primary)',
                  color: '#fff',
                  fontSize: 13,
                  cursor: busy ? 'default' : 'pointer',
                  opacity: busy ? 0.6 : 1,
                },
              },
              busy ? '存着……' : '存好',
            ),
            h(
              'button',
              {
                type: 'button',
                onClick: resetStore,
                disabled: busy,
                style: {
                  padding: '7px 14px',
                  borderRadius: 8,
                  border: '1px solid var(--dsw-alias-border-l1)',
                  background: 'transparent',
                  color: 'var(--dsw-alias-label-secondary)',
                  fontSize: 13,
                  cursor: busy ? 'default' : 'pointer',
                },
              },
              '恢复成共用值',
            ),
            saved ? h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-state-success-primary)' } }, saved) : null,
            error ? h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' } }, error) : null,
          ),
        )
      }

      // ---- 共用 -------------------------------------------------------------

      const globalView = () => {
        const set = (k) => (v) => setDraft((d) => ({ ...d, [k]: v }))
        const num = (k) => (e) => setDraft((d) => ({ ...d, [k]: Number(e.target.value) }))
        const saveGlobal = () =>
          runSave(
            () =>
              post({
                storeDir: data.config.storeDir,
                cliPath: data.config.cliPath,
                keyword: data.config.keyword,
                prompt: !!data.config.prompt,
                hook: !!draft.hook,
                gapHours: Number(draft.gapHours),
                stores: parseStores(storesText),
              }),
            '存好了',
          )
        const createStore = async () => {
          const name = newName.trim()
          if (!name) return
          setCreating(true)
          setError('')
          setSaved('')
          try {
            const r = await fetch('/dafeiyu/store/new', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ name }),
            })
            const text = await r.text()
            if (!text) throw new Error(`接口没回话（HTTP ${r.status}）`)
            let d
            try {
              d = JSON.parse(text)
            } catch {
              throw new Error(`接口回的不是 JSON（HTTP ${r.status}）`)
            }
            if (!d || !d.ok) throw new Error((d && d.error) || '新建失败')
            applyData(d)
            setNewName('')
            setSaved('建好了')
          } catch (e) {
            setError(String((e && e.message) || e))
          } finally {
            setCreating(false)
          }
        }
        return h(
          'div',
          null,
          h(Back, { onClick: back }),
          h('h2', { style: { fontSize: 16, margin: '0 0 4px' } }, '所有库共用'),
          h('p', { style: { ...hint, marginTop: 0, marginBottom: 20 } }, '库的列表、怎么叫醒、什么时候算隔了很久——这些不按库分。'),

          h(
            Field,
            {
              title: '记忆库',
              hint: '每行一个：呼唤词 = 目录。第一行是默认库；一个库可以有多个呼唤词，用分号隔开，比如 #大肥鱼;#大肥鱼2 = D:\\memory\\大肥鱼2。对话里说「切到 大肥鱼2」，那个会话才换过去，别的窗口不受影响。',
            },
            h('textarea', {
              style: { ...input, minHeight: 110, resize: 'vertical', fontFamily: 'inherit' },
              value: storesText,
              onChange: (e) => setStoresText(e.target.value),
            }),
          ),

          h(
            'div',
            { style: { display: 'flex', gap: 8, marginTop: -8, marginBottom: 8 } },
            h('input', {
              style: { ...input, flex: 1 },
              placeholder: '新的大肥鱼的名字',
              value: newName,
              onChange: (e) => setNewName(e.target.value),
            }),
            h(
              'button',
              {
                type: 'button',
                onClick: createStore,
                disabled: creating || !newName.trim(),
                style: {
                  padding: '7px 14px',
                  borderRadius: 8,
                  border: '1px solid var(--dsw-alias-border-l1)',
                  background: 'var(--dsw-alias-bg-layer-1)',
                  color: 'var(--dsw-alias-label-primary)',
                  fontSize: 13,
                  cursor: creating || !newName.trim() ? 'default' : 'pointer',
                  opacity: creating || !newName.trim() ? 0.6 : 1,
                  whiteSpace: 'nowrap',
                },
              },
              creating ? '建着……' : '新建大肥鱼',
            ),
          ),
          h('p', { style: { ...hint, marginTop: 0, marginBottom: 20 } }, '每建一位，就有一份只属于它的记忆；名字以后还能改。'),

          h('div', { style: row }, h('span', { style: sectionTitle }, '什么时候算「隔了很久」'), h('div', { style: hint })),
          h(
            Field,
            { title: '隔多少小时（小时）', hint: '超过这个时间再开口，我先校一遍权重、把碎片并起来。' },
            h('input', { style: input, type: 'number', min: 1, value: draft.gapHours, onChange: num('gapHours') }),
          ),
          h(
            Field,
            { title: '自动把记忆带进来', hint: '关掉的话，说到关键词也不会自动想起来。' },
            h(Switch, { checked: !!draft.hook, onChange: set('hook') }),
          ),

          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 12, marginTop: 6 } },
            h(
              'button',
              {
                type: 'button',
                onClick: saveGlobal,
                disabled: busy,
                style: {
                  padding: '7px 16px',
                  borderRadius: 8,
                  border: 'none',
                  background: 'var(--dsw-alias-brand-primary)',
                  color: '#fff',
                  fontSize: 13,
                  cursor: busy ? 'default' : 'pointer',
                  opacity: busy ? 0.6 : 1,
                },
              },
              busy ? '存着……' : '存好',
            ),
            saved ? h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-state-success-primary)' } }, saved) : null,
            error ? h('span', { style: { fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' } }, error) : null,
          ),
        )
      }

      // ---- 渲染 -------------------------------------------------------------

      if (!data) {
        return h(
          'div',
          { style: { padding: 24, fontSize: 13, color: 'var(--dsw-alias-label-secondary)' } },
          error ? `连不上记忆插件：${error}` : '正在读……',
        )
      }

      return h(
        'div',
        { style: { padding: '24px 28px', maxWidth: 640, fontSize: 13, color: 'var(--dsw-alias-label-primary)' } },
        page === 'list' ? listView() : page === 'store' ? storeView() : globalView(),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            {
              name: 'settings.section',
              id: 'dafeiyu',
              order: 25,
              label: () => '记忆',
            },
            Page,
          ),
        )
      },
    }
  },
})
