// FastMoss/郑和/Kalodata 商品信息一键复制 - 内容脚本
// 在 FastMoss / 郑和数据 / Kalodata 的商品详情页右下角显示悬浮按钮，
// 点击后提取【产品ID + 主图 + TikTok二维码 + 产品标题】并写入剪贴板（HTML表格格式），
// 可直接粘贴到 WPS/Excel 表格。

(function () {
  'use strict';

  const IS_FASTMOSS = /fastmoss\./.test(location.hostname);
  const IS_JAHADATA = /(^|\.)jahadata\.com$/.test(location.hostname);
  const IS_ZHENGHE = IS_JAHADATA || /zhenghedata\./.test(location.hostname);
  const IS_KALODATA = /kalodata\./.test(location.hostname);
  const FASTMOSS_PRODUCT_PATH = /\/(?:detail|product)\/(\d+)(?:\/|$)/;

  function isProductDetailPage() {
    const { pathname, search } = location;
    if (IS_JAHADATA) {
      return /\/product\/search\/detail(?:-old)?\/?$/.test(pathname) && /[?&]id=\d{10,}(?:&|$)/.test(search);
    }
    return (IS_FASTMOSS && FASTMOSS_PRODUCT_PATH.test(pathname)) ||
      (IS_ZHENGHE && /id=\d{10,}/.test(search)) ||
      (IS_KALODATA && /\/product\/detail/.test(pathname) && /id=\d{10,}/.test(search));
  }

  const BTN_ID = 'fm-copy-float-btn';
  const TOAST_ID = 'fm-copy-toast';
  const VERSION = '4.3.8';
  const ENABLE_KEY = 'fmCopyEnabled';
  const SAFE_KEY = 'fmSafeTitle';

  // ---------- 提取逻辑 ----------

  function getProductId() {
    // 郑和数据 / Kalodata：URL 的 id 参数（就是 TikTok 商品 ID）
    if (IS_ZHENGHE || IS_KALODATA) {
      const m = location.search.match(/[?&]id=(\d+)/);
      if (m) return m[1];
    }
    const mm = location.pathname.match(FASTMOSS_PRODUCT_PATH);
    if (mm) return mm[1];
    const a = document.querySelector('a[href*="tiktok.com/view/product"], a[href*="shop.tiktok.com"]');
    if (a) {
      const m2 = a.href.match(/product\/(\d+)/);
      if (m2) return m2[1];
    }
    return '';
  }

  function cleanTitleSuffix(t) {
    return String(t || '')
      .replace(/\s*[|｜]\s*FastMoss.*$/i, '')
      .replace(/\s*TikTok[^\n]*$/i, '')
      .replace(/[|｜\-–—]\s*.*(TikTok|FastMoss).*$/i, '')
      .replace(/[\s|｜\-–—]+$/i, '')
      .trim();
  }

  // ---------- 优先使用 FastMoss 自带「复制商品」按钮的标题 ----------

  // 在页面上找 FastMoss 的「复制商品」按钮（位于 TikTok 扫码弹窗内）
  function findFastMossCopyBtn() {
    const els = [...document.querySelectorAll('button, [role="button"], div, span, a')];
    for (const el of els) {
      const t = (el.textContent || '').trim();
      if (t === '复制商品' && el.children.length <= 4) {
        const r = el.getBoundingClientRect();
        if (r.width > 20 && r.height > 15) return el;
      }
    }
    return null;
  }

  // 点击 FastMoss 复制按钮，拦截并读取它写入剪贴板的内容
  async function captureFastMossCopyText() {
    const btn = findFastMossCopyBtn();
    if (!btn) return '';

    const captured = [];
    const origWrite = navigator.clipboard && navigator.clipboard.write
      ? navigator.clipboard.write.bind(navigator.clipboard)
      : null;
    if (origWrite) {
      navigator.clipboard.write = async (items) => {
        captured.push(items);
        return origWrite(items);
      };
    }
    const origExec = document.execCommand.bind(document);
    document.execCommand = function (cmd, ui, val) {
      if (cmd === 'copy' || cmd === 'cut') {
        let selText = '';
        try {
          selText = (window.getSelection() || {}).toString() || '';
        } catch (e) { /* ignore */ }
        captured.push({ exec: true, selText });
      }
      return origExec(cmd, ui, val);
    };

    btn.click();
    await new Promise((r) => setTimeout(r, 500));

    if (origWrite) navigator.clipboard.write = origWrite;
    document.execCommand = origExec;

    let text = '';
    for (const item of captured) {
      if (!item) continue;
      // execCommand 路径：直接取选中的文本
      if (item.exec) {
        if (item.selText && item.selText.length > text.length) text = item.selText;
        continue;
      }
      // Clipboard API 路径
      try {
        const clipItem = item[0];
        if (clipItem && clipItem.getType) {
          for (const type of ['text/html', 'text/plain']) {
            try {
              const blob = await clipItem.getType(type);
              const t = await blob.text();
              if (t && t.length > text.length) text = t;
            } catch (e) { /* 该类型不存在则跳过 */ }
          }
        }
      } catch (e) { /* 跳过 */ }
    }
    return text;
  }

  // 从 FastMoss 复制按钮复制的原文中取标题：
  // 不含链接 → 整段就是标题，原样返回（不改写）
  // 含链接 → 去掉链接行，剩余部分原样返回
  function extractTitleFromCopyText(text) {
    if (!text) return '';
    const plain = String(text)
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!plain) return '';
    // 整段不含链接：原样作为标题
    if (!/https?:\/\//i.test(plain)) return plain;
    // 含链接：拆行/拆段，去掉链接行，保留其余部分
    const parts = plain.split(/[\n\r\t]/).map((s) => s.trim()).filter(Boolean);
    const kept = parts
      .filter((p) => !/^https?:\/\//i.test(p))
      .map((p) => p.replace(/https?:\/\/\S+/g, '').trim())
      .filter(Boolean);
    return kept.join(' ').trim() || plain.replace(/https?:\/\/\S+/g, '').trim();
  }

  // 页面标题容器选择器（FastMoss 不同商品页结构不同，全部收集）：
  // - div.paragraph-text（部分页面标题直接在这个 div 里，overflow-hidden 只是 CSS 截断显示，textContent 完整）
  // - div.paragraph-text 内的 span.text-line-clamp（可展开的完整标题）
  // - 独立的 span.text-line-clamp
  // - h1 主标题
  const TITLE_SELECTORS = [
    'div[class*="paragraph-text"]',
    'div[class*="paragraph-text"] span[class*="text-line-clamp"]',
    'span[class*="text-line-clamp"][class*="content"]',
    'h1',
  ];

  // SPA 刚切页时给标题短暂的渲染时间。
  async function waitForTitleEl() {
    for (let i = 0; i < 5; i++) {
      const found = TITLE_SELECTORS.some((s) => document.querySelector(s));
      if (found) return;
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  // 已知的页面 UI 提示语（不是标题），收集 div.paragraph-text 时过滤掉
  const UI_NOISE = ['关于当前商品', '帮你分析', 'FastMoss AGENT', 'TikTok扫码', '手机TikTok扫一扫', '商品搜索', '商品简介'];

  // 标题：优先页面完整标题容器（h1 → span → div容器），
  // 再 og/title 兜底，最后才 FastMoss 复制按钮（它复制的标题可能被页面截断）
  async function getTitle() {
    // 郑和数据：标题在 .title-box（所见即所得，含中文/葡语/越南语按页面语言显示）
    if (IS_ZHENGHE) {
      for (let i = 0; i < 5; i++) {
        const el = document.querySelector('.detail-info-right .title-box') || document.querySelector('.title-box');
        if (el) {
          const t = (el.textContent || '').trim();
          if (t) return { title: t, fromFastMoss: false };
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      const og = document.querySelector('meta[property="og:title"]');
      const ct = og && og.content ? cleanTitleSuffix(og.content) : cleanTitleSuffix(document.title);
      return { title: ct, fromFastMoss: false };
    }

    // Kalodata：主标题在详情页信息区的加粗大字号 div（所见即所得）
    if (IS_KALODATA) {
      const sels = [
        '.product-detail-base-info [class~="text-ellipsis1"][class~="font-bold"]',
        'div.max-w-full.text-\\[24px\\].leading-\\[32px\\].text-base-default.text-ellipsis1.font-bold',
        'div.whitespace-nowrap.text-ellipsis.line-clamp-1',
      ];
      for (let i = 0; i < 5; i++) {
        for (const s of sels) {
          const el = document.querySelector(s);
          if (el) {
            const t = (el.textContent || '').trim();
            if (t && t.length >= 5) return { title: t, fromFastMoss: false };
          }
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      const og = document.querySelector('meta[property="og:title"]');
      const ct = og && og.content ? cleanTitleSuffix(og.content) : cleanTitleSuffix(document.title);
      return { title: ct, fromFastMoss: false };
    }

    const candidates = [];

    // 1) 等待标题元素渲染后，收集标题容器文本（div.paragraph-text / span.text-line-clamp / h1）
    await waitForTitleEl();
    const seenEl = new Set();
    for (const s of TITLE_SELECTORS) {
      document.querySelectorAll(s).forEach((el) => {
        if (seenEl.has(el)) return;
        seenEl.add(el);
        const t = (el.textContent || '').trim();
        if (!t) return;
        // div.paragraph-text 匹配了侧边栏菜单等非标题容器，过滤 UI 提示语
        if (UI_NOISE.some((n) => t.startsWith(n))) return;
        const isH1 = el.tagName === 'H1';
        const isSpan = el.tagName === 'SPAN';
        candidates.push({ t, weight: isH1 ? 0 : isSpan ? 1 : 2 });
      });
    }

    // 2) og:title / document.title（清理后缀，权重低）
    const og = document.querySelector('meta[property="og:title"]');
    if (og && og.content) {
      const ct = cleanTitleSuffix(og.content);
      if (ct) candidates.push({ t: ct, weight: 3 });
    }
    const dt = cleanTitleSuffix(document.title);
    if (dt) candidates.push({ t: dt, weight: 3 });

    // 去重（同一标题被 h1/span/div 重复收集时，保留权重最优的版本）+ 过滤无效项
    const seenMap = new Map();
    for (const c of candidates) {
      if (!c.t || c.t.length < 5 || /^https?:\/\//i.test(c.t)) continue;
      if (!seenMap.has(c.t) || c.weight < seenMap.get(c.t).weight) {
        seenMap.set(c.t, c);
      }
    }
    const unique = [...seenMap.values()];

    if (!unique.length) {
      try {
        const fastMossText = extractTitleFromCopyText(await captureFastMossCopyText());
        if (fastMossText.length >= 5) return { title: fastMossText, fromFastMoss: true };
      } catch (e) { /* 忽略 */ }
      return { title: '', fromFastMoss: false };
    }

    // 同一优先级内取最长 = 最完整
    const best = unique.sort((a, b) => a.weight - b.weight || b.t.length - a.t.length)[0];
    return { title: best.t, fromFastMoss: false };
  }

  // FastMoss 的图片 URL 带 ~tplv 处理参数，去掉后原图可能 404，因此直接保留原样
  function cleanImageUrl(url) {
    return url || '';
  }

  function getKalodataMainImage() {
    const detail = document.querySelector('.product-detail-base-info');
    const images = detail
      ? detail.querySelectorAll('.Component-Image.cursor-zoom-in, .kalo_border.cursor-zoom-in')
      : document.querySelectorAll('.kalo_border.cursor-zoom-in');
    let best = '';
    let bestArea = 0;
    for (const el of images) {
      const background = getComputedStyle(el).backgroundImage;
      const url = background.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
      if (!url || !/^https:\/\/img\.(kalocdn\.com|kalowave\.cn)\//i.test(url)) continue;
      const { width, height } = el.getBoundingClientRect();
      const area = width * height;
      if (area > bestArea) {
        bestArea = area;
        best = url;
      }
    }
    return best;
  }

  function getMainImage(allowFallback = true) {
    // Kalodata 的主图是详情区的 CSS 背景图。找不到时留空，避免把站点图标贴进表格。
    if (IS_KALODATA) return getKalodataMainImage();
    // 郑和数据新版图册把当前主图放在 .img-container，缩略图位于其外。
    if (IS_ZHENGHE) {
      const img = document.querySelector('.detail-info-left .img-container img.ant-image-img')
        || document.querySelector('.detail-info-left img.ant-image-img')
        || document.querySelector('.detail-info-right .image-box img')
        || document.querySelector('.detail-info-left img');
      if (img) {
        const src = img.currentSrc || img.src || '';
        return cleanImageUrl(src) || src;
      }
    }
    // 优先：商品图（tt_product / product 域名下）
    const candidates = [...document.querySelectorAll('img[src*="tt_product"], img[src*="/product/"]')];
    if (candidates.length) {
      candidates.sort((a, b) => {
        const ar = a.getBoundingClientRect();
        const br = b.getBoundingClientRect();
        return br.width * br.height - ar.width * ar.height;
      });
      const best = candidates[0];
      const src = best.currentSrc || best.src || '';
      return cleanImageUrl(src) || src;
    }
    if (!allowFallback) return '';
    // 兜底：页面中最大的非图标图片
    const all = [...document.querySelectorAll('img')].filter((i) => {
      const s = i.src || '';
      return (
        s.startsWith('http') &&
        !s.includes('logo') &&
        !s.endsWith('.svg') &&
        !s.includes('openIcon') &&
        !s.includes('illustrate') &&
        !s.includes('guest.png') &&
        !s.includes('regions/')
      );
    });
    all.sort((a, b) => {
      const ar = a.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      return br.width * br.height - ar.width * ar.height;
    });
    for (const img of all) {
      if ((img.naturalWidth || img.getBoundingClientRect().width) >= 150) {
        const src = img.currentSrc || img.src || '';
        return cleanImageUrl(src) || src;
      }
    }
    return '';
  }

  function getQrLink(id) {
    if (!id) return '';
    const links = document.querySelectorAll(
      'a[href^="https://shop.tiktok.com/"], a[href^="https://www.tiktok.com/shop/pdp/"], a[href^="https://shop-uk.tiktokw.eu/pdp/"]',
    );
    for (const a of links) {
      const url = new URL(a.href);
      const match = url.pathname.match(/^\/+(view\/product|shop\/pdp|pdp)\/(\d+)\/?$/);
      if (match?.[2] !== id) continue;
      url.pathname = '/' + match[1] + '/' + id;
      return url.href;
    }
    const hint = (new URLSearchParams(location.search).get('region') || '').toUpperCase();
    const region = /^[A-Z]{2}$/.test(hint) ? hint : 'BR';
    return `https://shop.tiktok.com/view/product/${id}?region=${region}&locale=en&source=agency`;
  }
  // ---------- 图片处理 ----------

  // 通过后台脚本下载图片（扩展权限，绕开跨域）并转 base64
  function fetchImageAsDataUrl(url) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ type: 'fetch-image', url }, (resp) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (resp && resp.ok && resp.dataUrl) {
          resolve(resp.dataUrl);
        } else {
          reject(new Error((resp && resp.error) || '图片下载失败'));
        }
      });
    });
  }

  // 图片/二维码内存缓存：同一商品重复点击秒出，不用重新下载图片
  const imgDataCache = new Map();
  const qrCache = new Map();
  const COPY_IMAGE_WAIT_MS = 750;
  const KALODATA_BACKGROUND_START_MS = 250;
  const PAGE_IMAGE_WAIT_MS = 1500;
  const BACKGROUND_IMAGE_WAIT_MS = 3500;
  const MAX_CACHED_ASSETS = 12;

  function waitForAsset(operation, timeout) {
    let timer;
    const deadline = new Promise((resolve) => { timer = setTimeout(() => resolve(''), timeout); });
    return Promise.race([operation, deadline]).finally(() => clearTimeout(timer));
  }

  // 页面请求较慢时，Kalodata 提前让后台尝试同一张主图，并使用先成功的结果。
  async function getImageDataUrl(url) {
    const page = waitForAsset(getPageImageDataUrl(url), PAGE_IMAGE_WAIT_MS).catch(() => '');
    const direct = IS_KALODATA ? await waitForAsset(page, KALODATA_BACKGROUND_START_MS) : await page;
    if (direct) return direct;
    const background = waitForAsset(fetchImageAsDataUrl(url), BACKGROUND_IMAGE_WAIT_MS).catch(() => '');
    if (!IS_KALODATA) return background;
    const first = await Promise.race([page, background]);
    return first || await page || await background;
  }

  async function getPageImageDataUrl(url) {
    const response = await fetch(url, {
      credentials: 'omit', cache: 'force-cache', signal: AbortSignal.timeout(PAGE_IMAGE_WAIT_MS),
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const blob = await response.blob();
    if (!blob.type.startsWith('image/')) throw new Error('非图片响应');
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('图片读取失败'));
      reader.readAsDataURL(blob);
    });
  }

  // 保持原图尺寸、高画质输出（仅做格式统一为 JPEG，不缩小尺寸）
  function normalizeImage(dataUrl, quality) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        if (!w || !h) {
          resolve(dataUrl);
          return;
        }
        try {
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality || 0.95));
        } catch (e) {
          resolve(dataUrl); // 画布被污染时退回原图
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  function getMainImageDataUrl(url) {
    if (!url) return '';
    const cached = imgDataCache.get(url);
    if (cached) return cached;

    // 预加载和点击共用正在下载的图片。失败不缓存，稍后再点可重试。
    const download = getImageDataUrl(url).then(async (raw) => {
      if (!raw || /^data:image\/jpeg;/i.test(raw)) return raw;
      return await waitForAsset(normalizeImage(raw, 0.95), 750) || raw;
    }).catch(() => '').then((image) => {
      if (imgDataCache.get(url) === download) {
        if (image) imgDataCache.set(url, image);
        else imgDataCache.delete(url);
      }
      return image;
    });
    imgDataCache.set(url, download);
    if (imgDataCache.size > MAX_CACHED_ASSETS) imgDataCache.delete(imgDataCache.keys().next().value);
    return download;
  }

  function prefetchMainImage(pageUrl, update, retries = 4) {
    if (pageUrl !== location.href || update !== buttonUpdate || document.hidden ||
        !licenseIsActive(licenseStatus)) return;
    const image = getMainImage(false);
    if (image) void getMainImageDataUrl(image);
    else if (retries > 0) setTimeout(() => prefetchMainImage(pageUrl, update, retries - 1), 300);
  }

  // 直接绘制二维码模块，避免等待中间 GIF 解码。四周保留 4 个模块的留白。
  function makeQrPng(text) {
    if (qrCache.has(text)) return qrCache.get(text);
    try {
      const qr = qrcode(0, 'M');
      qr.addData(text, 'Byte');
      qr.make();
      const modules = qr.getModuleCount();
      const margin = 4;
      const scale = Math.max(1, Math.floor(300 / (modules + 2 * margin)));
      let data;
      try {
        const size = (modules + 2 * margin) * scale;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#000000';
        for (let row = 0; row < modules; row++) {
          for (let col = 0; col < modules; col++) {
            if (qr.isDark(row, col)) ctx.fillRect((col + margin) * scale, (row + margin) * scale, scale, scale);
          }
        }
        data = canvas.toDataURL('image/png');
      } catch (error) {
        data = qr.createDataURL(4, 16);
      }
      qrCache.set(text, data);
      if (qrCache.size > MAX_CACHED_ASSETS) qrCache.delete(qrCache.keys().next().value);
      return data;
    } catch (error) {
      return '';
    }
  }

  // ---------- 组装 ----------

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      // 非 ASCII 字符（重音字母、中文等）转成数字实体 &#xxx;，
      // 实体是纯 ASCII，无论 WPS/Excel 用什么编码解码都不会乱码
      .replace(/[^\x00-\x7F]/g, (c) => '&#' + c.charCodeAt(0) + ';');
  }

  function buildMainImageCell(data) {
    if (data.imgDataUrl) {
      return '<img src="' + esc(data.imgDataUrl) + '" width="120" height="120" style="object-fit:contain;" />';
    }
    if (/^https?:\/\//i.test(data.imgUrl)) return '<a href="' + esc(data.imgUrl) + '">主图链接</a>';
    return '';
  }

  // 只输出一行数据（ID、图片、二维码、标题 4 个单元格），不含表头
  // 不指定字体，让 WPS/Excel 使用默认字体，避免字体显示差异
  // 用完整 HTML 文档 + <meta charset="utf-8"> 声明编码
  // ID 列用 mso-number-format 强制文本，避免 WPS/Excel 把19位数字当数值丢精度
  // safeTitle=true 时标题用纯 ASCII（拉丁重音转无重音），任何编码都不乱；false 时用数字实体保留完整重音
  function buildHtml(data, safeTitle) {
    const titleCell = safeTitle ? esc(plainSafe(data.title)) : esc(data.title);
    const table =
      '<table border="0" cellpadding="4" cellspacing="0" style="border-collapse:collapse;">' +
      '<tr>' +
      '<td style="mso-number-format:\'\\@\';padding:4px;border:1px solid #cccccc;text-align:center;white-space:nowrap;">' + esc(data.id) + '</td>' +
      '<td style="padding:4px;border:1px solid #cccccc;text-align:center;">' +
      buildMainImageCell(data) +
      '</td>' +
      '<td style="padding:4px;border:1px solid #cccccc;text-align:center;">' +
      (data.qrDataUrl ? '<img src="' + data.qrDataUrl + '" width="100" height="100" />' : '') +
      '</td>' +
      '<td style="padding:4px;border:1px solid #cccccc;">' + titleCell + '</td>' +
      '</tr>' +
      '</table>';
    return (
      '<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head><body>' +
      table +
      '</body></html>'
    );
  }

  // execCommand 兜底专用 HTML：ID 加零宽空格强制文本（该路径不保留 mso-number-format）、
  // 标题纯 ASCII（该路径会还原实体并可能按 GBK 编码，必须用安全字符）
  function buildSafeHtml(data) {
    const table =
      '<table border="0" cellpadding="4" cellspacing="0" style="border-collapse:collapse;">' +
      '<tr>' +
      '<td style="mso-number-format:\'\\@\';padding:4px;border:1px solid #cccccc;text-align:center;white-space:nowrap;">' + esc('\u200B' + data.id) + '</td>' +
      '<td style="padding:4px;border:1px solid #cccccc;text-align:center;">' +
      buildMainImageCell(data) +
      '</td>' +
      '<td style="padding:4px;border:1px solid #cccccc;text-align:center;">' +
      (data.qrDataUrl ? '<img src="' + data.qrDataUrl + '" width="100" height="100" />' : '') +
      '</td>' +
      '<td style="padding:4px;border:1px solid #cccccc;">' + esc(plainSafe(data.title)) + '</td>' +
      '</tr>' +
      '</table>';
    return (
      '<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head><body>' +
      table +
      '</body></html>'
    );
  }

  function buildPlainText(data) {
    // 文本通道：ID 前置零宽空格强制文本格式（避免纯文本粘贴时被当数字变科学计数法）
    return ['\u200B' + data.id, plainSafe(data.title), data.imgUrl, data.qrLink].join('\t');
  }

  // ---------- 剪贴板 ----------

  // 纯文本通道的安全化处理：
  // - 拉丁重音（葡语 ê/ç、越南语 ư/ả 等）转纯 ASCII（Tênis→Tenis），
  //   避免中文 Windows 某些程序按 GBK 解码 UTF-8 字节时出现乱码（ê→锚、ç→莽）；
  // - 中文及中文标点保留（GBK/UTF-16 都支持中文，不能像重音那样剥离）。
  // 表格通道(text/html)不受影响，保留完整重音字符。
  function plainSafe(s) {
    return String(s == null ? '' : s)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\x00-\x7F\u4e00-\u9fa5\u3000-\u303f\uff00-\uffef\u2014\u2018\u2019\u201c\u201d\u2026]/g, '');
  }

  async function writeClipboard(data, safeTitle, canWrite) {
    // 方案1（优先）：async ClipboardItem。
    // 注意：ClipboardItem 的 type 必须是标准 MIME 且不能带 charset 参数，
    // 否则构造抛错会回退到 execCommand（该路径会丢失 mso-number-format 导致 ID 变科学计数法）。
    // text/html：数字实体 + mso-number-format（表格粘贴完整重音、ID 文本格式）；
    // text/plain：安全化（纯文本粘贴永不乱码）。
    try {
      if (navigator.clipboard && window.ClipboardItem) {
        const item = new ClipboardItem({
          'text/html': new Blob([buildHtml(data, safeTitle)], { type: 'text/html' }),
          'text/plain': new Blob([plainSafe(buildPlainText(data))], { type: 'text/plain' }),
        });
        await navigator.clipboard.write([item]);
        return;
      }
      throw new Error('no-async-clipboard');
    } catch (e) {
      // 方案2（兜底）：execCommand 复制「安全版 HTML」——图片/二维码(base64 ASCII)+ID零宽+纯ASCII标题。
      // 该路径会还原实体并可能按 GBK 写 CF_TEXT，所以必须用安全字符，绝不产生乱码。
      if (canWrite() && copyViaExecCommand(buildSafeHtml(data))) return;
      throw new Error('剪贴板写入失败');
    }
  }

  // 浏览器原生选区复制：把安全版 HTML 放入隐藏可编辑区，选中后 execCommand('copy')
  function copyViaExecCommand(html) {
    try {
      const holder = document.createElement('div');
      holder.setAttribute('contenteditable', 'true');
      holder.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      holder.innerHTML = html;
      document.body.appendChild(holder);
      const range = document.createRange();
      range.selectNodeContents(holder);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      const ok = document.execCommand('copy');
      sel.removeAllRanges();
      holder.remove();
      return ok;
    } catch (e) {
      return false;
    }
  }

  // 表格写入失败时，保留 ID、安全化标题和 TikTok 链接。
  // 文本版只含：零宽空格+ID、安全化标题（拉丁重音转ASCII、中文保留）、TikTok链接。
  // 无论 async 还是 execCommand、无论 WPS/记事本按什么编码读，都不会乱码。
  async function writeTextOnly(data) {
    const text = ['\u200B' + data.id, plainSafe(data.title), data.qrLink].join('\t');
    try {
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([
          new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }) }),
        ]);
        return;
      }
      throw new Error('no-async-clipboard');
    } catch (e) {
      if (!copyTextViaExec(text)) throw new Error('剪贴板写入失败');
    }
  }

  // 纯文本 execCommand 兜底（textarea 选区复制）
  function copyTextViaExec(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) {
      return false;
    }
  }

  // ---------- UI ----------

  const BTN_POS_KEY = 'fm-copy-btn-pos';

  // 按钮可拖动：按住拖到任意位置，位置自动记住（下次打开还是那里）
  // 持久化双保险：localStorage + chrome.storage.local（无痕/受限环境下也可靠）
  function saveBtnPos(left, top) {
    const data = { left, top };
    try { localStorage.setItem(BTN_POS_KEY, JSON.stringify(data)); } catch (e) { /* 忽略 */ }
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({ [BTN_POS_KEY]: data });
      }
    } catch (e) { /* 忽略 */ }
  }

  function loadBtnPos() {
    try {
      const saved = localStorage.getItem(BTN_POS_KEY);
      if (saved) {
        const p = JSON.parse(saved);
        if (typeof p.left === 'number' && typeof p.top === 'number') return p;
      }
    } catch (e) { /* 忽略 */ }
    return null;
  }

  // 窗口大小变化（如半屏/全屏切换）时，把按钮钳制回视口内，防止记忆位置跑到屏幕外
  function clampBtnToViewport(btn) {
    if (!btn || !btn.isConnected) return;
    const maxLeft = Math.max(0, window.innerWidth - btn.offsetWidth - 8);
    const maxTop = Math.max(0, window.innerHeight - btn.offsetHeight - 8);
    let left = parseInt(btn.style.left, 10);
    let top = parseInt(btn.style.top, 10);
    if (isNaN(left)) left = maxLeft;
    if (isNaN(top)) top = maxTop;
    const clampedLeft = Math.min(Math.max(0, left), maxLeft);
    const clampedTop = Math.min(Math.max(0, top), maxTop);
    if (clampedLeft !== left || clampedTop !== top) {
      btn.style.left = clampedLeft + 'px';
      btn.style.top = clampedTop + 'px';
      btn.style.right = 'auto';
      btn.style.bottom = 'auto';
      saveBtnPos(clampedLeft, clampedTop);
    }
  }

  function makeDraggable(btn) {
    let dragging = false;
    let moved = false;
    let startX = 0, startY = 0, origLeft = 0, origTop = 0;

    const applyPos = (left, top) => {
      btn.style.left = left + 'px';
      btn.style.top = top + 'px';
      btn.style.right = 'auto';
      btn.style.bottom = 'auto';
    };

    // 窗口大小变化时钳制按钮在视口内（防止半屏后按钮跑到屏幕外）
    if (!window.__fmResizeBound) {
      window.__fmResizeBound = true;
      let resizeTimer = null;
      window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          const b = document.getElementById(BTN_ID);
          if (b) clampBtnToViewport(b);
        }, 150);
      });
    }

    // 恢复上次保存的位置（先 localStorage，再异步补 chrome.storage）
    const saved = loadBtnPos();
    if (saved) applyPos(saved.left, saved.top);
    // 立即钳制一次：如果当前窗口已是半屏，旧位置可能超出视口，拉回可视区
    requestAnimationFrame(() => clampBtnToViewport(btn));
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(BTN_POS_KEY, (r) => {
          if (!r || !r[BTN_POS_KEY]) return;
          const p = r[BTN_POS_KEY];
          // 用户在异步回调前已手动拖动过，则不覆盖
          if (!btn.dataset.userMoved && typeof p.left === 'number' && typeof p.top === 'number') {
            applyPos(p.left, p.top);
            requestAnimationFrame(() => clampBtnToViewport(btn));
          }
        });
      }
    } catch (e) { /* 忽略 */ }

    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('a')) return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      const rect = btn.getBoundingClientRect();
      origLeft = rect.left;
      origTop = rect.top;
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      e.preventDefault();
    });

    btn.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return; // 小于阈值视为点击
      moved = true;
      btn.classList.add('fm-copy-dragging');
      const left = Math.min(Math.max(0, origLeft + dx), window.innerWidth - btn.offsetWidth);
      const top = Math.min(Math.max(0, origTop + dy), window.innerHeight - btn.offsetHeight);
      btn.style.left = left + 'px';
      btn.style.top = top + 'px';
      btn.style.right = 'auto';
      btn.style.bottom = 'auto';
    });

    const stopDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      btn.classList.remove('fm-copy-dragging');
      try { btn.releasePointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      if (moved) {
        e.preventDefault();
        e.stopPropagation();
        btn.dataset.dragMoved = '1';
        btn.dataset.userMoved = '1';
        saveBtnPos(
          parseInt(btn.style.left, 10) || 0,
          parseInt(btn.style.top, 10) || 0
        );
      }
    };

    btn.addEventListener('pointerup', stopDrag);
    btn.addEventListener('pointercancel', stopDrag);
  }

  function ensureButton() {
    let btn = document.getElementById(BTN_ID);
    if (btn) return btn;
    btn = document.createElement('button');
    btn.id = BTN_ID;
    btn.type = 'button';
    btn.innerHTML = '<span class="fm-copy-icon">⧉</span><span class="fm-copy-text">检查激活状态</span><span class="fm-copy-ver">v' + VERSION + '</span>';
    document.body.appendChild(btn);
    btn.addEventListener('click', onCopyClick);
    makeDraggable(btn);
    return btn;
  }

  function showToast(msg, isError) {
    let toast = document.getElementById(TOAST_ID);
    if (!toast) {
      toast = document.createElement('div');
      toast.id = TOAST_ID;
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.className = isError ? 'fm-copy-toast fm-copy-toast--error' : 'fm-copy-toast';
    toast.classList.add('fm-copy-toast--show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove('fm-copy-toast--show'), 3000);
  }

  function updateButtonLabel(btn, status) {
    const text = licenseIsActive(status) ? '复制商品' : !status ? '检查激活状态' :
      status.expiresAt ? '卡密已到期' : '激活后复制';
    btn.querySelector('.fm-copy-text').textContent = text;
  }

  async function onCopyClick() {
    const btn = document.getElementById(BTN_ID);
    if (!btn || btn.disabled) return;
    // 刚拖完按钮：不触发复制
    if (btn.dataset.dragMoved) {
      delete btn.dataset.dragMoved;
      return;
    }
    if (!chrome.runtime?.id) {
      showToast('扩展已重新加载，请刷新商品页后再复制。', true);
      return;
    }
    const txt = btn.querySelector('.fm-copy-text');
    btn.disabled = true;
    btn.title = '';
    const startedAt = performance.now();
    const pageUrl = location.href;
    const revision = licenseRevision;
    const onCurrentPage = () => pageUrl === location.href && document.getElementById(BTN_ID) === btn;
    const canWrite = () => onCurrentPage() && chrome.runtime?.id && copyEnabled !== false &&
      revision === licenseRevision && licenseIsActive(licenseStatus);
    try {
      if (!licenseStatus) await requestLicenseStatus();
      if (!onCurrentPage() || revision !== licenseRevision || copyEnabled === false) return;
      if (!licenseIsActive(licenseStatus)) {
        const message = !licenseStatus ? '暂时无法读取卡密状态，请稍后重试或刷新商品页。' :
          licenseStatus.expiresAt ? '卡密已到期，请在扩展弹窗输入新卡密。' :
            '请点击浏览器工具栏的扩展图标，输入卡密激活。';
        showToast(message, true);
        return;
      }
      txt.textContent = '读取商品…';
      showToast('正在复制…');
      const id = getProductId();
      const imageDeadline = Date.now() + COPY_IMAGE_WAIT_MS;
      const initialImageUrl = getMainImage(false);
      const initialImage = getMainImageDataUrl(initialImageUrl);
      const qrLink = getQrLink(id);
      const qrDataUrl = qrLink ? makeQrPng(qrLink) : '';
      const titleInfo = await getTitle();
      if (!canWrite()) return;
      const title = titleInfo.title;
      const imgUrl = getMainImage();

      if (!id && !title && !imgUrl) {
        throw new Error('未识别到商品信息，请确认在FastMoss/郑和数据/Kalodata商品详情页');
      }

      const image = imgUrl === initialImageUrl ? imgDataCache.get(imgUrl) ?? initialImage : getMainImageDataUrl(imgUrl);
      const imageStartedAt = performance.now();
      let imgDataUrl = image;
      if (typeof image !== 'string') {
        txt.textContent = '准备主图…';
        imgDataUrl = await waitForAsset(image, Math.max(0, imageDeadline - Date.now()));
      }
      if (!canWrite()) return;
      const data = { id, title, imgUrl, qrLink, imgDataUrl, qrDataUrl };
      const safeTitle = safeTitlesEnabled !== false;
      const writeStartedAt = performance.now();
      txt.textContent = '写入剪贴板…';
      try {
        await writeClipboard(data, safeTitle, canWrite);
      } catch (error) {
        if (!canWrite()) return;
        await writeTextOnly(data);
        showToast('表格写入失败，已复制商品 ID、标题和链接。', true);
        return;
      } finally {
        const finishedAt = performance.now();
        if (finishedAt - startedAt >= 1000) {
          btn.title = `本次约 ${Math.round(finishedAt - startedAt)} 毫秒，读取商品 ${Math.round(imageStartedAt - startedAt)} 毫秒，等待主图 ${Math.round(writeStartedAt - imageStartedAt)} 毫秒，写入剪贴板 ${Math.round(finishedAt - writeStartedAt)} 毫秒`;
        }
      }
      if (imgUrl && !imgDataUrl) {
        showToast('已复制，主图暂未加载，图片列保留主图链接。稍后可重试。', true);
      } else if (IS_KALODATA && !imgDataUrl) {
        showToast('已复制商品信息，未找到 Kalodata 主图，图片列已留空', true);
      } else {
        showToast('✓ 已复制！v' + VERSION + ' ' + (safeTitle ? '标题安全模式 ' : '') + (titleInfo.fromFastMoss ? '标题来自FastMoss复制按钮，' : '') + '到WPS按Ctrl+V粘贴');
      }
    } catch (e) {
      showToast('复制失败：' + (e && e.message ? e.message : e), true);
    } finally {
      updateButtonLabel(btn, licenseStatus);
      btn.disabled = false;
    }
  }

  // 页面切换路由或授权变化时重新检查按钮状态。
  let buttonUpdate = 0;
  let copyEnabled;
  let safeTitlesEnabled;
  let preferencesReady;
  let licenseRevision = 0;
  let licenseStatus = null;
  let licenseRequest = null;

  function licenseIsActive(status) {
    return status?.active === true && (status.expiresAt === null || Date.now() < status.expiresAt);
  }

  function invalidateLicense() {
    licenseRevision++;
    licenseStatus = null;
    licenseRequest = null;
  }
  async function init() {
    if (!chrome.runtime?.id) return;
    const update = ++buttonUpdate;
    const pageUrl = location.href;
    if (!isProductDetailPage()) {
      removeButton();
      return;
    }
    if (copyEnabled === undefined || safeTitlesEnabled === undefined) {
      preferencesReady ??= readPreferences();
      await preferencesReady;
      if (update !== buttonUpdate || pageUrl !== location.href || !chrome.runtime?.id) return;
    }
    if (!copyEnabled) {
      removeButton();
      return;
    }
    const btn = ensureButton();
    if (!btn.disabled) updateButtonLabel(btn, licenseStatus);
    if (!licenseStatus) await requestLicenseStatus();
    if (update !== buttonUpdate || pageUrl !== location.href) return;
    if (!btn.disabled) updateButtonLabel(btn, licenseStatus);
    if (licenseIsActive(licenseStatus) && !document.hidden) {
      prefetchMainImage(pageUrl, update);
      const qrLink = getQrLink(getProductId());
      if (qrLink) void makeQrPng(qrLink);
    }
  }

  async function readPreferences() {
    let settings;
    try {
      settings = await waitForAsset(chrome.storage.local.get({ [ENABLE_KEY]: true, [SAFE_KEY]: true }), 1200);
    } catch (error) { /* 读取失败时使用默认设置，授权仍需验证 */ }
    copyEnabled ??= settings?.[ENABLE_KEY] !== false;
    safeTitlesEnabled ??= settings?.[SAFE_KEY] !== false;
  }

  function removeButton() {
    const old = document.getElementById(BTN_ID);
    if (old) old.remove();
    const toast = document.getElementById(TOAST_ID);
    if (toast) toast.remove();
  }

  async function readLicenseStatus() {
    try {
      const status = await waitForAsset(chrome.runtime.sendMessage({ type: 'license:status' }), 1200);
      return typeof status?.active === 'boolean' ? { active: status.active, expiresAt: status.expiresAt ?? null } : null;
    } catch (error) {
      return null;
    }
  }

  function requestLicenseStatus() {
    if (licenseRequest) return licenseRequest;
    const request = readLicenseStatus().then((status) => {
      if (licenseRequest !== request) return;
      licenseRequest = null;
      licenseStatus = status;
    });
    licenseRequest = request;
    return request;
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes[SAFE_KEY]) safeTitlesEnabled = changes[SAFE_KEY].newValue !== false;
    if (changes[ENABLE_KEY]) copyEnabled = changes[ENABLE_KEY].newValue !== false;
    if (changes.fmLicense || changes.fmInstallCode) invalidateLicense();
    if (changes[ENABLE_KEY] || changes.fmLicense || changes.fmInstallCode) init();
  });
  init();

  let lastUrl = location.href;
  function refreshPageState() {
    if (!chrome.runtime?.id) return;
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      init();
      return;
    }
    const expired = licenseStatus?.active && !licenseIsActive(licenseStatus);
    if (expired) licenseStatus = { ...licenseStatus, active: false };
    if (!copyEnabled || !isProductDetailPage()) return;
    const btn = document.getElementById(BTN_ID);
    if (!btn) updateButtonLabel(ensureButton(), licenseStatus);
    else if (expired && !btn.disabled) updateButtonLabel(btn, licenseStatus);
  }
  window.navigation?.addEventListener('currententrychange', refreshPageState);
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    invalidateLicense();
    init();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) init();
  });
  setInterval(refreshPageState, 800);
})();
