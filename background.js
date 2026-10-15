// FastMoss 商品信息一键复制 - 后台脚本
// 负责在扩展权限下下载商品图片并转成 base64，绕过页面跨域限制

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === 'fetch-image') {
    fetch(message.url, { credentials: 'omit', cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error('图片下载失败 HTTP ' + res.status);
        return res.blob();
      })
      .then((blob) => blobToDataUrl(blob))
      .then((dataUrl) => sendResponse({ ok: true, dataUrl }))
      .catch((err) => sendResponse({ ok: false, error: String(err && err.message || err) }));
    return true; // 异步响应
  }
  return false;
});

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('图片转码失败'));
    reader.readAsDataURL(blob);
  });
}
