// FastMoss 商品信息一键复制 - 后台脚本
// 负责在扩展权限下下载商品图片并转成 base64，绕过页面跨域限制
importScripts('license.js');

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  let response;
  switch (message?.type) {
    case 'license:status':
      response = getLicenseStatus();
      break;
    case 'license:activate':
      if (sender.url !== chrome.runtime.getURL('popup.html')) return false;
      response = activateLicense(message.card);
      break;
    case 'fetch-image':
      response = fetchImage(message.url);
      break;
    default:
      return false;
  }
  response.then(sendResponse, (err) => sendResponse({ ok: false, error: String(err.message || err) }));
  return true;
});

async function fetchImage(url) {
  if (!(await getLicenseStatus()).active) throw new Error('请先用卡密激活扩展。');
  const res = await fetch(url, { credentials: 'omit', cache: 'force-cache', signal: AbortSignal.timeout(3200) });
  if (!res.ok) throw new Error('图片下载失败 HTTP ' + res.status);
  return { ok: true, dataUrl: await blobToDataUrl(await res.blob()) };
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('图片转码失败'));
    reader.readAsDataURL(blob);
  });
}
