// popup：控制「复制商品」按钮的开关 + 标题安全模式开关
const ENABLE_KEY = 'fmCopyEnabled';
const SAFE_KEY = 'fmSafeTitle';
const toggle = document.getElementById('toggle');
const safeToggle = document.getElementById('safeTitleToggle');

// 读取当前开关状态（标题安全模式默认开启，保证不乱码）
chrome.storage.local.get({ [ENABLE_KEY]: true, [SAFE_KEY]: true }, (r) => {
  toggle.checked = r[ENABLE_KEY] !== false;
  safeToggle.checked = r[SAFE_KEY] !== false;
});

// 切换时保存，content script 会实时响应
toggle.addEventListener('change', () => {
  chrome.storage.local.set({ [ENABLE_KEY]: toggle.checked });
});
safeToggle.addEventListener('change', () => {
  chrome.storage.local.set({ [SAFE_KEY]: safeToggle.checked });
});
