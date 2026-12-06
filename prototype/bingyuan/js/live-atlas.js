/* 看山冰原实时数据适配与同源本地缓存（浏览器 & Node 通用） */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.LiveAtlas = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DB_NAME = 'kanshan-room-atlases-v1';
  const STORE_NAME = 'maps';
  const MAX_CACHED = 30;
  const CONTEXT_RE = /^[0-9a-f]{20}$/;

  const LIVE_BANDS = [
    { k: 'shallow', name: '浅水 · 补充证据', y0: 492, y1: 632 },
    { k: 'mid',     name: '中层 · 具体化与条件', y0: 632, y1: 782 },
    { k: 'deep',    name: '深水 · 提供反例', y0: 782, y1: 932 },
  ];

  const DIR_LAYOUT = {
    '上游': { key: 'up', x: 150 },
    '平行': { key: 'par', x: 400 },
    '反向': { key: 'opp', x: 800 },
    '下游': { key: 'down', x: 1050 },
  };

  let dbOpening = null;
  function openDb() {
    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new Error('当前环境不支持 IndexedDB'));
    }
    if (!dbOpening) {
      dbOpening = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(STORE_NAME)) {
            req.result.createObjectStore(STORE_NAME, { keyPath: 'context' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('无法打开本地地图缓存'));
      });
    }
    return dbOpening;
  }

  async function putCachedAtlas(atlas) {
    if (!atlas || !CONTEXT_RE.test(atlas.context || '') || !Array.isArray(atlas.sources)) return;
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ ...atlas, cachedAt: Date.now() });
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    const txTrim = db.transaction(STORE_NAME, 'readwrite');
    const storeTrim = txTrim.objectStore(STORE_NAME);
    const getAllReq = storeTrim.getAll();
    getAllReq.onsuccess = () => {
      const items = getAllReq.result || [];
      if (items.length <= MAX_CACHED) return;
      items.sort((a, b) => (a.cachedAt || 0) - (b.cachedAt || 0));
      for (const old of items.slice(0, items.length - MAX_CACHED)) {
        if (old.context !== atlas.context) storeTrim.delete(old.context);
      }
    };
  }

  async function getCachedAtlas(context) {
    if (!CONTEXT_RE.test(context || '')) return null;
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const req = db.transaction(STORE_NAME).objectStore(STORE_NAME).get(context);
      req.onsuccess = () => {
        const res = req.result;
        resolve(res && res.context === context && Array.isArray(res.sources) ? res : null);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function loadExploration(context, fetchImpl = typeof fetch === 'function' ? fetch : null) {
    if (!CONTEXT_RE.test(context || '')) {
      const err = new Error('探索上下文标识无效，请返回重新检索。');
      err.expired = false;
      throw err;
    }
    let res = null;
    let payload = null;
    let serverError = '';
    let expired = false;

    if (fetchImpl) {
      try {
        res = await fetchImpl('/api/research/exploration', {
          method: 'POST',
          mode: 'same-origin', redirect: 'error',
          headers: globalThis.SessionKeys?.researchHeaders() || { 'Content-Type': 'application/json' },
          body: JSON.stringify({ context }),
        });
        payload = await res.json().catch(() => null);
        if (res.ok && payload && payload.context === context && Array.isArray(payload.sources)) {
          putCachedAtlas(payload).catch(() => {});
          return { atlas: payload, fromCache: false, warnings: payload.warnings || [] };
        }
        expired = res.status === 400;
        serverError = payload?.error || '冰原探索暂不可用。';
      } catch (e) {
        serverError = e?.message || '无法连接自习室本地服务。';
      }
    }

    const cached = await getCachedAtlas(context).catch(() => null);
    if (cached) {
      return {
        atlas: cached,
        fromCache: true,
        warnings: [...(cached.warnings || []), '服务端缓存已离开或离线，正在展示本机保存的同次检索地图。'],
      };
    }

    const err = new Error(serverError || '这次探索已离开服务缓存，请返回使用原问题重新检索。');
    err.expired = expired;
    throw err;
  }

  function shortTitle(text, limit = 16) {
    const s = String(text || '');
    return s.length > limit ? s.slice(0, limit - 1) + '…' : s;
  }

  function bandKeyForRelation(relation) {
    if (relation === '提供反例') return 'deep';
    if (relation === '具体化' || relation === '限定条件') return 'mid';
    return 'shallow';
  }

  function buildLiveIcefieldModel(atlas, opts = {}) {
    const rows = Array.isArray(atlas?.sources) ? atlas.sources : [];
    const sourceById = new Map();
    for (const r of rows) {
      if (r && typeof r.id === 'string') sourceById.set(r.id, r);
    }

    const themeGroups = new Map();
    for (const r of rows) {
      const keys = r.themes && typeof r.themes === 'object' ? Object.keys(r.themes) : [];
      const names = keys.length ? keys : ['待归类'];
      for (const themeName of names) {
        if (!themeGroups.has(themeName)) themeGroups.set(themeName, []);
        themeGroups.get(themeName).push(r);
      }
    }

    const tailRank = (name) => (name === '待归类' ? 2 : name === '关联较弱' ? 1 : 0);
    const orderedThemes = [...themeGroups.entries()].sort((a, b) => {
      const ra = tailRank(a[0]);
      const rb = tailRank(b[0]);
      if (ra !== rb) return ra - rb;
      if (b[1].length !== a[1].length) return b[1].length - a[1].length;
      return a[0].localeCompare(b[0], 'zh');
    });

    const bergIndexMap = new Map();
    const bergs = orderedThemes.map(([themeName, members], idx) => {
      const bergId = 'theme_' + idx;
      bergIndexMap.set(bergId, idx);

      const anchorIds = new Set();
      for (const r of members) {
        const d = r.deep && r.deep[themeName];
        if (d && d.anchor) anchorIds.add(d.anchor);
      }

      const aboveRows = [];
      const underRows = [];
      for (const r of members) {
        if (r.deep && r.deep[themeName]) underRows.push(r);
        else aboveRows.push(r);
      }

      aboveRows.sort((a, b) => {
        const aa = anchorIds.has(a.id) ? 1 : 0;
        const ba = anchorIds.has(b.id) ? 1 : 0;
        if (aa !== ba) return ba - aa;
        const va = a.votes === null || a.votes === undefined ? -1 : Number(a.votes);
        const vb = b.votes === null || b.votes === undefined ? -1 : Number(b.votes);
        return vb - va;
      });

      const above = aboveRows.map((r) => ({
        id: r.id,
        post: r.id,
        t: r.title,
        author: r.author || '',
        role: r.type || '知乎内容',
        votes: r.votes ?? null,
        excerpt: r.excerpt || '',
        themeQuote: (r.themes && r.themes[themeName]) || r.claim || '',
        url: r.url || '',
        selectedComments: Array.isArray(r.selectedComments) ? r.selectedComments : [],
        commentCount: r.comments ?? null,
        date: r.date ?? null,
        population: r.population || '',
        isAnchor: anchorIds.has(r.id),
      }));

      const under = { shallow: [], mid: [], deep: [] };
      for (const r of underRows) {
        const d = r.deep[themeName];
        const bandKey = bandKeyForRelation(d.relation);
        const anchorRow = d.anchor ? sourceById.get(d.anchor) : null;
        const anchorShort = anchorRow ? shortTitle(anchorRow.title, 14) : '';
        const srcParts = [];
        if (d.relation) srcParts.push(d.relation);
        if (anchorShort) srcParts.push('补充《' + anchorShort + '》');
        else if (r.author) srcParts.push(r.author);
        under[bandKey].push({
          post: r.id,
          sourceId: r.id,
          t: r.title,
          quote: d.quote || (r.themes && r.themes[themeName]) || r.claim || '',
          relation: d.relation || '',
          label: d.label || '',
          anchorId: d.anchor || '',
          anchorTitle: anchorRow ? anchorRow.title : '',
          author: r.author || '',
          role: r.type || '知乎内容',
          votes: r.votes ?? null,
          src: srcParts.join(' · ') || '水下补充',
        });
      }

      const rep = above[0];
      const conclusion = rep?.themeQuote
        || `共 ${members.length} 份材料：水上 ${above.length} 份，水下 ${underRows.length} 份`;

      return {
        id: bergId,
        kind: idx === 0 && members.length > 1 ? 'core' : 'berg',
        name: themeName,
        emoji: '🧊',
        conclusion,
        count: members.length,
        aboveCount: above.length,
        underCount: underRows.length,
        above,
        under,
        classification: atlas.classification || '',
      };
    });

    const postsById = Object.create(null);
    const sourcePrimaryBerg = new Map();
    for (const r of rows) {
      const keys = r.themes && typeof r.themes === 'object' ? Object.keys(r.themes) : [];
      const firstTheme = keys[0] || '待归类';
      let primaryBerg = bergs.find((b) => b.name === firstTheme) || bergs[0] || null;
      const deepEntries = Object.entries(r.deep || {}).map(([theme, d]) => {
        const anchorRow = d?.anchor ? sourceById.get(d.anchor) : null;
        return {
          theme,
          anchorId: d?.anchor || '',
          anchorTitle: anchorRow ? anchorRow.title : '',
          quote: d?.quote || '',
          relation: d?.relation || '',
          label: d?.label || '',
        };
      });
      const bergIdx = primaryBerg ? (bergIndexMap.get(primaryBerg.id) ?? 0) : 0;
      sourcePrimaryBerg.set(r.id, { bergIndex: bergIdx, bergId: primaryBerg ? primaryBerg.id : '' });
      postsById[r.id] = {
        id: r.id,
        title: r.title,
        author: r.author || '',
        role: r.type || '知乎内容',
        type: r.type || '知乎内容',
        votes: r.votes ?? null,
        commentCount: r.comments ?? null,
        selectedComments: Array.isArray(r.selectedComments) ? r.selectedComments : [],
        body: r.excerpt || '',
        url: r.url || '',
        date: r.date ?? null,
        population: r.population || '',
        themes: r.themes || {},
        deep: r.deep || {},
        deepEntries,
        primaryBergId: primaryBerg ? primaryBerg.id : '',
        primaryBergIndex: bergIdx,
      };
    }

    const fallbackSlots = [
      { key: 'up', x: 150 },
      { key: 'par', x: 400 },
      { key: 'opp', x: 800 },
      { key: 'down', x: 1050 },
    ];
    const usedSlots = new Set();
    const relatedIslands = (Array.isArray(atlas?.related) ? atlas.related : []).slice(0, 4).map((item, idx) => {
      const mapped = DIR_LAYOUT[item.direction];
      const slot = mapped && !usedSlots.has(mapped.key)
        ? mapped
        : fallbackSlots.find((s) => !usedSlots.has(s.key)) || fallbackSlots[idx % 4];
      usedSlots.add(slot.key);
      return {
        key: slot.key,
        x: slot.x,
        dir: item.direction || '关联',
        hint: item.kind || '关联方向',
        q: item.title || '',
        url: item.url || '',
        kind: item.kind || '',
        reason: item.reason || '',
      };
    });

    const warnings = Array.isArray(opts.warnings)
      ? opts.warnings
      : (Array.isArray(atlas?.warnings) ? atlas.warnings : []);

    return {
      context: atlas?.context || '',
      query: atlas?.query || '',
      mode: atlas?.mode || '',
      classification: atlas?.classification || '',
      fromCache: Boolean(opts.fromCache),
      warnings,
      bands: LIVE_BANDS,
      bergs,
      field: { key: 'main', q: atlas?.query || '', bergs },
      postsById,
      relatedIslands,
      locateSource(id) {
        const post = postsById[id];
        if (!post) return null;
        const loc = sourcePrimaryBerg.get(id);
        return { bergIndex: loc ? loc.bergIndex : 0, bergId: loc ? loc.bergId : '', post };
      },
    };
  }

  return {
    LIVE_BANDS,
    putCachedAtlas,
    getCachedAtlas,
    loadExploration,
    buildLiveIcefieldModel,
  };
});
