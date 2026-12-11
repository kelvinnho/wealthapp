// Encrypted GitHub Gist backups with complete, versioned device snapshots.
(function () {
  'use strict';

  const CLOUD_CFG_KEY = 'wealth_cloud_cfg_v1';
  const appPath = (window.location?.pathname || '/').replace(/[^/]*$/, '');
  const DEVICE_CREDENTIALS = 'wealth_cloud_device_v1:' + appPath;
  const GIST_API_BASE = 'https://api.github.com';
  const MANIFEST_FILE = 'wealth_manifest.json';
  const CORE_FILE = 'wealth_core.json';
  const PBKDF2_ITER = 100000;

  const DEFAULT_CFG = {
    token: '',
    gistId: '',
    passphrase: '',
    username: '',
    autoDaily: true,
    autoOnChange: false,
    lastSyncAt: null,
    lastSyncDate: null,
    lastSyncDirection: null, // PUSH | PULL
    lastRemoteUpdatedAt: null,
    lastSyncedEncrypted: null,
    lastError: null
  };

  let cfg = (function loadCfg() {
    try {
      const raw = localStorage.getItem(CLOUD_CFG_KEY);
      if (raw) {
        const safe = JSON.parse(raw);
        delete safe.token;
        delete safe.passphrase;
        localStorage.setItem(CLOUD_CFG_KEY, JSON.stringify(safe));
        return Object.assign({}, DEFAULT_CFG, safe);
      }
    } catch (e) {}
    return Object.assign({}, DEFAULT_CFG);
  })();

  let syncBusy = false;
  let autoInitDone = false;
  let changeDebounceTimer = null;
  let toastHandler = null;
  const listeners = new Set();
  let remembered = false;
  let restoring = true;

  function saveCfg(patch) {
    cfg = Object.assign({}, cfg, patch || {});
    try {
      const { token, passphrase, ...preferences } = cfg;
      localStorage.setItem(CLOUD_CFG_KEY, JSON.stringify(preferences));
    } catch (e) {}
    emit();
    return cfg;
  }

  function emit() {
    const snap = getStatus();
    listeners.forEach((fn) => {
      try { fn(snap); } catch (e) {}
    });
  }

  function todayStr() {
    return window.WealthStore ? window.WealthStore.todayISO() : new Date().toISOString().slice(0, 10);
  }

  function isConfigured(c) {
    const target = c || cfg;
    return Boolean(target && target.token && target.token.trim() && target.gistId && target.gistId.trim());
  }

  function getStatus() {
    const today = todayStr();
    return {
      configured: isConfigured(cfg),
      locked: Boolean(cfg.gistId && !isConfigured(cfg)),
      remembered,
      restoring,
      hasToken: Boolean(cfg.token && cfg.token.trim()),
      gistId: cfg.gistId || '',
      username: cfg.username || '',
      encrypted: Boolean(cfg.passphrase && cfg.passphrase.length > 0),
      autoDaily: cfg.autoDaily !== false,
      autoOnChange: Boolean(cfg.autoOnChange),
      syncedToday: Boolean(cfg.lastSyncDate === today),
      lastSyncAt: cfg.lastSyncAt,
      lastSyncDate: cfg.lastSyncDate,
      lastSyncDirection: cfg.lastSyncDirection,
      lastRemoteUpdatedAt: cfg.lastRemoteUpdatedAt,
      lastError: cfg.lastError,
      busy: syncBusy
    };
  }

  // ---- Lightweight Deterministic Fingerprint for Yearly Shard Diffing ----
  function fastHash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36) + '_' + str.length;
  }

  // ---- Web Crypto API: AES-256-GCM + PBKDF2-SHA256 Zero-Knowledge Encryption ----
  function bytesToBase64(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function base64ToBytes(b64) {
    const binary = atob(b64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }

  function forgetDevice() {
    localStorage.removeItem(DEVICE_CREDENTIALS);
    remembered = false;
    emit();
  }

  async function rememberCredentials() {
    const key = await window.WealthStore.getDeviceCredentialKey(true);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const {gistId, username, token, passphrase} = cfg;
    const data = new TextEncoder().encode(JSON.stringify({gistId, username, token, passphrase}));
    const ciphertext = await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, data);
    localStorage.setItem(DEVICE_CREDENTIALS, JSON.stringify({iv:bytesToBase64(iv), ct:bytesToBase64(new Uint8Array(ciphertext))}));
    remembered = true;
    emit();
  }

  async function restoreCredentials() {
    let raw;
    try {
      raw = localStorage.getItem(DEVICE_CREDENTIALS);
      if (!raw || !cfg.gistId || cfg.recoveryOnly) return;
      const {iv, ct} = JSON.parse(raw);
      const key = await window.WealthStore.getDeviceCredentialKey();
      const plain = await crypto.subtle.decrypt({name:'AES-GCM', iv:base64ToBytes(iv)}, key, base64ToBytes(ct));
      const saved = JSON.parse(new TextDecoder().decode(plain));
      if (saved.gistId !== cfg.gistId || saved.username !== cfg.username || !saved.token || !saved.passphrase) return;
      if (localStorage.getItem(DEVICE_CREDENTIALS) !== raw) return;
      cfg.token = saved.token;
      cfg.passphrase = saved.passphrase;
      remembered = true;
    } catch (_) {
      cfg.lastError = '未能讀取裝置憑證，請重新解鎖。';
    } finally {
      restoring = false;
      emit();
    }
  }

  async function deriveAesKey(passphrase, saltBytes) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('此瀏覽環境不支援加密功能（請於 HTTPS 網址下使用）');
    }
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(passphrase),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: PBKDF2_ITER,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encodeFileObject(obj, passphrase) {
    const plainJson = JSON.stringify(obj);
    if (!passphrase.trim()) throw new Error('上傳需要同步加密密碼');

    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(passphrase, salt);
    const cipherBuf = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(plainJson)
    );
    return JSON.stringify({
      encrypted: true,
      v: 1,
      alg: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256',
      iter: PBKDF2_ITER,
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ct: bytesToBase64(new Uint8Array(cipherBuf))
    });
  }

  async function decodeFileText(text, passphrase) {
    const parsed = JSON.parse(text);
    if (!parsed || !parsed.encrypted) return parsed;

    if (!passphrase) {
      throw new Error('此雲端備份已啟用端對端加密，請先輸入「同步加密密碼」');
    }
    try {
      const salt = base64ToBytes(parsed.salt);
      const iv = base64ToBytes(parsed.iv);
      const ct = base64ToBytes(parsed.ct);
      const key = await deriveAesKey(passphrase, salt);
      const plainBuf = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        ct
      );
      return JSON.parse(new TextDecoder().decode(plainBuf));
    } catch (e) {
      throw new Error('解密失敗：同步加密密碼不正確或雲端檔案受損');
    }
  }

  // ---- Multi-Year Sharding Helper ----
  function partitionState(st) {
    const core = Object.assign({}, st);
    const txs = Array.isArray(st.transactions) ? st.transactions : [];
    delete core.transactions;

    const byYear = {};
    txs.forEach((tx) => {
      const y = tx && tx.date && /^\d{4}/.test(tx.date) ? tx.date.slice(0, 4) : 'other';
      if (!byYear[y]) byYear[y] = [];
      byYear[y].push(tx);
    });

    const years = Object.keys(byYear).sort();
    const yearHashes = {};
    years.forEach((y) => {
      yearHashes[y] = fastHash(JSON.stringify(byYear[y]));
    });

    const manifest = {
      schema: 'wealth-gist-v1',
      schemaVersion: (st.meta && st.meta.schemaVersion) || '1.9',
      appVersion: (st.meta && st.meta.appVersion) || '',
      updatedAt: (st.meta && st.meta.updatedAt) || new Date().toISOString(),
      revision: (st.meta && st.meta.revision) || 0,
      encrypted: false,
      years,
      yearHashes,
      txCount: txs.length,
      accountCount: (st.accounts || []).length,
      cardCount: (st.cards || []).length,
      investmentCount: (st.investments || []).length
    };

    return { manifest, core, byYear };
  }

  // ---- GitHub REST API Wrapper ----
  async function ghFetch(path, opts, tokenOverride) {
    const tk = String(tokenOverride != null ? tokenOverride : cfg.token || '').trim();
    if (!tk) throw new Error('尚未填入 GitHub Token');

    const headers = Object.assign(
      {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${tk}`,
        'X-GitHub-Api-Version': '2022-11-28'
      },
      (opts && opts.headers) || {}
    );
    if (opts && opts.body) {
      headers['Content-Type'] = 'application/json';
    }

    const url = GIST_API_BASE + path;
    const res = await fetch(url, {
      method: (opts && opts.method) || 'GET',
      headers,
      body: opts && opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store'
    });

    if (res.status === 401) {
      if (tk === cfg.token) {
        forgetDevice();
        saveCfg({token:'', passphrase:''});
      }
      throw new Error('GitHub Token 無效或已過期，請重新檢查權限');
    }
    if (res.status === 403) {
      throw new Error('GitHub Token 權限不足（請確認已開啟 Gists 讀寫權限）');
    }
    if (res.status === 404) {
      throw new Error('找不到指定的私有 Gist（請確認 Gist ID 或留空自動尋找）');
    }
    if (!res.ok) {
      let msg = `GitHub API 錯誤 (${res.status})`;
      try {
        const errJson = await res.json();
        if (errJson && errJson.message) msg = `${msg}: ${errJson.message}`;
      } catch (_) {}
      throw new Error(msg);
    }
    return res.json();
  }

  async function readGistFileContent(fileObj) {
    if (!fileObj) return null;
    if (!fileObj.truncated && typeof fileObj.content === 'string') {
      return fileObj.content;
    }
    if (fileObj.raw_url) {
      const res = await fetch(fileObj.raw_url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`讀取大型分年檔失敗 (${res.status})`);
      return res.text();
    }
    return fileObj.content || null;
  }

  function inspectGist(gist, username) {
    if (!gist || gist.public !== false || !username || gist.owner?.login?.toLowerCase() !== username.toLowerCase()) {
      throw new Error('只可使用自己的非公開 Gist。');
    }
    if (!gist.files?.[MANIFEST_FILE]) throw new Error('此 Gist 並非 Wealth 帳本備份。');
  }

  async function readManifest(gist) {
    const mf = JSON.parse(await readGistFileContent(gist.files[MANIFEST_FILE]));
    if (mf?.schema !== 'wealth-gist-v1' || !Array.isArray(mf.years) ||
        !Number.isSafeInteger(mf.txCount) || mf.txCount < 0 || !mf.yearHashes ||
        mf.years.some(y => typeof y !== 'string' || !/^(?:\d{4}|other)$/.test(y)) ||
        new Set(mf.years).size !== mf.years.length ||
        (mf.writer != null && !/^[a-f0-9-]{36}$/.test(mf.writer))) {
      throw new Error('雲端備份清單損壞。');
    }
    return mf;
  }

  function prefixOf(mf) { return mf.writer ? 'device_' + mf.writer + '_' : ''; }

  async function yearHash(rows, algorithm) {
    const json = JSON.stringify(rows);
    if (algorithm !== 'SHA-256') return fastHash(json);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(json));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,'0')).join('');
  }

  async function reconstruct(gist, mf, password) {
    const prefix = prefixOf(mf);
    const files = gist.files;
    const expected = mf.years.map(y => prefix + 'tx_' + y + '.json').sort();
    const actual = Object.keys(files).filter(name => name.startsWith(prefix) && /^tx_(?:\d{4}|other)\.json$/.test(name.slice(prefix.length))).sort();
    if (JSON.stringify(expected) !== JSON.stringify(actual)) throw new Error('年份檔案與備份清單不符。');
    async function decode(name) {
      const raw = await readGistFileContent(files[name]);
      if (!raw || Boolean(JSON.parse(raw)?.encrypted) !== Boolean(mf.encrypted)) throw new Error('備份檔案缺失或加密狀態不符。');
      return decodeFileText(raw, password);
    }
    const coreFile = await decode(prefix + CORE_FILE);
    const wrapped = coreFile?.format === 'wealth-encrypted-core-v2';
    if ((mf.hashAlgorithm === 'SHA-256' || wrapped) &&
        (!wrapped || JSON.stringify(coreFile.manifest) !== JSON.stringify(mf))) throw new Error('備份清單與已加密主檔不符。');
    const core = wrapped ? coreFile.ledger : coreFile;
    const transactions = [];
    for (const year of mf.years) {
      const records = await decode(prefix + 'tx_' + year + '.json');
      if (!Array.isArray(records) || await yearHash(records, mf.hashAlgorithm) !== mf.yearHashes[year] ||
          records.some(t => (/^\d{4}/.test(t?.date) ? t.date.slice(0, 4) : 'other') !== year)) {
        throw new Error('年份檔案完整性檢查失敗。');
      }
      for (const t of records) transactions.push(t);
    }
    if (transactions.length !== mf.txCount ||
        [['accounts','accountCount'],['cards','cardCount'],['investments','investmentCount']].some(([key,count]) =>
          mf[count] != null && (core?.[key] || []).length !== mf[count])) throw new Error('帳本筆數與備份清單不符。');
    transactions.sort((a,b) => String(b.date).localeCompare(String(a.date)) || String(b.time || '').localeCompare(String(a.time || '')));
    return window.WealthStore.validateBackup({ ...core, transactions });
  }

  function deviceId() {
    const key = 'wealth_cloud_device_v1';
    let id = localStorage.getItem(key);
    if (!id || !/^[a-f0-9-]{36}$/.test(id)) {
      id = crypto.randomUUID();
      localStorage.setItem(key, id);
    }
    return id;
  }

  function remoteVersion(gist, mf) {
    return gist.history?.[0]?.version || mf.version || JSON.stringify([mf.updatedAt, mf.revision, mf.yearHashes]);
  }

  async function writerHeads(gist) {
    const heads = {};
    for (const [name,file] of Object.entries(gist?.files || {})) {
      const match = /^head_([a-f0-9-]{36})\.json$/.exec(name);
      if (match) heads[match[1]] = JSON.parse(await readGistFileContent(file)).version;
    }
    return heads;
  }

  async function prepareBackup(st, password, gist) {
    const {manifest, core, byYear} = partitionState(st);
    const writer = deviceId();
    manifest.writer = writer;
    manifest.version = crypto.randomUUID();
    manifest.writers = { ...await writerHeads(gist), [writer]: manifest.version };
    manifest.encrypted = true;
    const prefix = prefixOf(manifest);
    const files = {};
    manifest.hashAlgorithm = 'SHA-256';
    for (const year of manifest.years) manifest.yearHashes[year] = await yearHash(byYear[year], manifest.hashAlgorithm);
    files[prefix + CORE_FILE] = {content: await encodeFileObject({format:'wealth-encrypted-core-v2', manifest, ledger:core}, password)};
    for (const year of manifest.years) {
      files[prefix + 'tx_' + year + '.json'] = {content: await encodeFileObject(byYear[year], password)};
    }
    const header = {content: JSON.stringify(manifest)};
    files[MANIFEST_FILE] = files['head_' + writer + '.json'] = header;
    // Verify the complete candidate (including every re-encrypted year) before publishing it.
    await reconstruct({files}, manifest, password);
    for (const name of Object.keys(gist?.files || {})) {
      if ((name.startsWith(prefix + 'tx_') || /^tx_(?:\d{4}|other)\.json$/.test(name) || name === CORE_FILE) && !files[name]) files[name] = null;
    }
    return {manifest, files};
  }

  async function discover(token, username) {
    let page = 1;
    for (;;) {
      const list = await ghFetch('/gists?per_page=100&page=' + page++, {}, token);
      const found = list.find(g => g.public === false && g.owner?.login === username && g.files?.[MANIFEST_FILE]);
      if (found || list.length < 100) return found?.id;
    }
  }

  async function operate(fn) {
    await ready;
    if (syncBusy) throw new Error('另一項同步正在進行。');
    syncBusy = true;
    emit();
    try {
      const locks = globalThis.navigator?.locks;
      return await (locks ? locks.request('wealth-cloud-sync', fn) : fn());
    } catch (err) {
      saveCfg({lastError: err.message});
      throw err;
    } finally { syncBusy = false; emit(); }
  }

  async function testAndConnect(input) {
    const token = String(input.token || '').trim();
    const password = String(input.passphrase || '');
    if (!token || !password.trim()) throw new Error('連線上傳需要 Token 及同步加密密碼。');
    return operate(async () => {
      await window.WealthStore.flush();
      const {login: username} = await ghFetch('/user', {}, token);
      let gistId = String(input.gistId || '').trim() || await discover(token, username);
      const existing = Boolean(gistId);
      const mode = existing ? (input.gistId ? 'LINKED' : 'FOUND_EXISTING') : 'CREATED_NEW';
      let gist, mf, recoveryReason = '';
      if (existing) {
        gist = await ghFetch('/gists/' + encodeURIComponent(gistId), {}, token);
        inspectGist(gist, username);
        mf = await readManifest(gist);
        if (mf.txCount || mf.updatedAt || gist.files[prefixOf(mf) + CORE_FILE]) {
          const oldPassword = cfg.gistId === gistId && !cfg.recoveryOnly && cfg.passphrase ? cfg.passphrase : password;
          try { await reconstruct(gist, mf, oldPassword); }
          catch (error) {
            recoveryReason = error.message;
            if (oldPassword !== password) {
              try { await reconstruct(gist, mf, password); recoveryReason = ''; } catch (_) {}
            }
          }
        }
      } else {
        const st = window.WealthStore.getState();
        if (!st.meta.onboardingDone) throw new Error('請先建立本機帳本。');
        const backup = await prepareBackup(st, password);
        gist = await ghFetch('/gists', {method:'POST', body:{description:'Wealth encrypted ledger', public:false, files:backup.files}}, token);
        gistId = gist.id;
        gist = await ghFetch('/gists/' + encodeURIComponent(gistId), {}, token);
        inspectGist(gist, username);
        mf = await readManifest(gist);
        await reconstruct(gist, mf, password);
      }
      const same = existing && cfg.gistId === gistId;
      // Invalidate earlier consent before changing the account, password or token.
      if (localStorage.getItem(DEVICE_CREDENTIALS)) forgetDevice();
      saveCfg({token, passphrase:password, gistId, username, recoveryOnly:Boolean(recoveryReason), lastError:recoveryReason || null,
        lastVersion: existing ? (same ? cfg.lastVersion : null) : remoteVersion(gist,mf),
        lastSyncAt: existing ? (same ? cfg.lastSyncAt : null) : new Date().toISOString(),
        lastSyncDate: existing ? (same ? cfg.lastSyncDate : null) : todayStr(),
        lastSyncDirection: existing ? (same ? cfg.lastSyncDirection : null) : 'PUSH',
        lastRemoteUpdatedAt: existing ? (same ? cfg.lastRemoteUpdatedAt : null) : mf.updatedAt});
      if (input.rememberDevice && !recoveryReason) {
        try { await rememberCredentials(); }
        catch (_) { throw new Error('已連線，但未能安全保存裝置憑證。本次仍可同步，下次請重新解鎖。'); }
      }
      return {ok:true, mode:recoveryReason ? 'NEEDS_RECOVERY' : mode, recoveryReason, username, gistId, remoteManifest:{...mf, expectedVersion:remoteVersion(gist,mf)}};
    });
  }

  async function pushToCloud(opts = {}) {
    if (!isConfigured() || !cfg.passphrase.trim()) throw new Error('請先解鎖加密同步。');
    return operate(async () => {
      const store = window.WealthStore;
      await store.flush();
      const st = store.getState();
      if (!st.meta.onboardingDone) throw new Error('請先建立本機帳本。');
      const path = '/gists/' + encodeURIComponent(cfg.gistId);
      const get = async () => {
        const gist = await ghFetch(path);
        inspectGist(gist, cfg.username);
        return {gist, mf:await readManifest(gist)};
      };
      const conflict = (mf, expectedVersion = version) => {
        saveCfg({lastError:'雲端帳本已變更，請選擇還原版本或確認覆蓋。'});
        return {ok:false, conflict:true, remoteManifest:{...mf, expectedVersion}};
      };
      const {gist,mf} = await get();
      const version = remoteVersion(gist,mf);
      const heads = await writerHeads(gist);
      const diverged = Object.entries(heads).some(([id,v]) => mf.writers?.[id] !== v);
      if (!opts.force && (cfg.recoveryOnly || version !== cfg.lastVersion || diverged)) return conflict(mf);
      if (opts.force && opts.expectedVersion !== version) return conflict(mf);
      const backup = await prepareBackup(st, cfg.passphrase, gist);
      const latest = await get();
      if (remoteVersion(latest.gist,latest.mf) !== version) return conflict(latest.mf, remoteVersion(latest.gist,latest.mf));
      await ghFetch(path, {method:'PATCH', body:{files:backup.files}});
      const saved = await get();
      if (saved.mf.version !== backup.manifest.version ||
          Object.entries(await writerHeads(saved.gist)).some(([id,v]) => saved.mf.writers?.[id] !== v)) return conflict(saved.mf, remoteVersion(saved.gist,saved.mf));
      await reconstruct(saved.gist, saved.mf, cfg.passphrase);
      saveCfg({recoveryOnly:false, lastVersion:remoteVersion(saved.gist,saved.mf), lastSyncAt:new Date().toISOString(),
        lastSyncDate:todayStr(), lastSyncDirection:'PUSH', lastRemoteUpdatedAt:saved.mf.updatedAt, lastSyncedEncrypted:true, lastError:null});
      return {ok:true, encrypted:true, ...backup.manifest, uploadedYears:backup.manifest.years.length};
    });
  }

  async function pullFromCloud(opts = {}) {
    return operate(async () => {
      const store = window.WealthStore;
      await store.flush();
      const start = store.getState();
      const token = opts.token || cfg.token, password = opts.passphrase ?? cfg.passphrase;
      const {login:username} = await ghFetch('/user', {}, token);
      const gistId = opts.gistId || cfg.gistId || await discover(token, username);
      if (!gistId) throw new Error('找不到備份 Gist。');
      const path = '/gists/' + encodeURIComponent(gistId) + (opts.sha ? '/' + encodeURIComponent(opts.sha) : '');
      const gist = await ghFetch(path, {}, token);
      inspectGist(gist, username);
      const mf = await readManifest(gist);
      const restored = await reconstruct(gist, mf, password);
      if (remembered && (cfg.token !== token || cfg.passphrase !== password || cfg.gistId !== gistId || cfg.username !== username)) forgetDevice();
      await store.hydrateFromCloudState(restored, start);
      saveCfg({token,passphrase:password,gistId,username,recoveryOnly:false,lastVersion:opts.sha || remoteVersion(gist,mf),
        lastSyncAt:new Date().toISOString(),lastSyncDate:todayStr(),lastSyncDirection:'PULL',
        lastRemoteUpdatedAt:mf.updatedAt,lastSyncedEncrypted:mf.encrypted,lastError:null});
      return {ok:true, gistId, username, txCount:mf.txCount, yearsCount:mf.years.length, updatedAt:mf.updatedAt};
    });
  }

  async function listRevisions() {
    if (!isConfigured(cfg)) return [];
    const commits = await ghFetch(`/gists/${encodeURIComponent(cfg.gistId)}/commits?per_page=15`, { method: 'GET' });
    if (!Array.isArray(commits)) return [];
    return commits.map((c) => ({
      sha: c.version,
      committedAt: c.committed_at,
      additions: (c.change_status && c.change_status.additions) || 0,
      deletions: (c.change_status && c.change_status.deletions) || 0
    }));
  }

  function disconnect() {
    forgetDevice();
    cfg = Object.assign({}, DEFAULT_CFG);
    try {
      localStorage.removeItem(CLOUD_CFG_KEY);
    } catch (e) {}
    emit();
  }

  // ---- Daily & On-Change Auto-Sync Scheduler ----
  async function maybeAutoDailySync() {
    await ready;
    await window.WealthStore.ready;
    if (!isConfigured(cfg) || cfg.recoveryOnly || cfg.autoDaily === false || syncBusy) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const st = window.WealthStore && window.WealthStore.getState();
    if (!st || !st.meta || !st.meta.onboardingDone) return;
    if (cfg.lastSyncDate === todayStr()) return;

    try {
      const res = await pushToCloud({ force: false, reason: 'DAILY' });
      if (res && res.ok && toastHandler) {
        toastHandler('今日帳本已自動備份至雲端');
      } else if (res && res.conflict && toastHandler) {
        toastHandler('雲端有更新備份，請至設定頁確認還原');
      }
    } catch (_) {
      // Silent on background failure; error is persisted to lastError for Settings view
    }
  }

  function initAutoSync(onToast) {
    toastHandler = onToast || null;
    if (autoInitDone) return;
    autoInitDone = true;

    // Wait 2.5s on boot so IndexedDB hydration finishes cleanly before evaluating daily sync
    setTimeout(() => {
      maybeAutoDailySync();
    }, 2500);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          maybeAutoDailySync();
        }
      });
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        maybeAutoDailySync();
      });
    }

    if (window.WealthStore && window.WealthStore.subscribe) {
      window.WealthStore.subscribe((st, info) => {
        if (!info || info.source !== 'LOCAL') return;
        if (!isConfigured(cfg) || cfg.recoveryOnly || !cfg.autoOnChange) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (changeDebounceTimer) clearTimeout(changeDebounceTimer);
        changeDebounceTimer = setTimeout(() => {
          pushToCloud({ force: false, reason: 'AUTO' }).catch(() => {});
        }, 15000);
      });
    }
  }

  const ready = restoreCredentials();
  window.WealthCloud = {
    ready,
    forgetDevice,
    getConfig() {
      return Object.assign({}, cfg);
    },
    getStatus,
    updatePreferences(patch) {
      const allowed = {};
      if ('autoDaily' in patch) allowed.autoDaily = Boolean(patch.autoDaily);
      if ('autoOnChange' in patch) allowed.autoOnChange = Boolean(patch.autoOnChange);
      return saveCfg(allowed);
    },
    subscribe(fn) {
      listeners.add(fn);
      fn(getStatus());
      return () => listeners.delete(fn);
    },
    testAndConnect,
    pushToCloud,
    pullFromCloud,
    listRevisions,
    disconnect,
    maybeAutoDailySync,
    initAutoSync
  };
})();
