const ENABLE_KEY = 'fmCopyEnabled';
const SAFE_KEY = 'fmSafeTitle';
const toggle = document.getElementById('toggle');
const safeToggle = document.getElementById('safeTitleToggle');
const statusText = document.getElementById('activationStatus');
const activationForm = document.getElementById('activationForm');
const licenseCard = document.getElementById('licenseCard');
const activateButton = document.getElementById('activate');
const settings = document.getElementById('settings');
const remaining = document.getElementById('licenseRemaining');
const changeLicense = document.getElementById('changeLicense');
let countdown;

function showStatus(message, isError = false) {
  statusText.textContent = message;
  statusText.classList.toggle('error', isError);
}

function showActivationForm(message, isError = false) {
  clearInterval(countdown);
  settings.hidden = true;
  remaining.hidden = true;
  changeLicense.hidden = true;
  activationForm.hidden = false;
  showStatus(message, isError);
}

function showActivated(expiresAt) {
  clearInterval(countdown);
  licenseCard.value = '';
  activationForm.hidden = true;
  changeLicense.hidden = false;
  remaining.hidden = true;
  settings.hidden = false;
  showStatus('已激活');
  if (expiresAt === null) return;

  function updateRemaining() {
    const seconds = Math.ceil((expiresAt - Date.now()) / 1000);
    if (seconds <= 0) {
      showActivationForm('卡密已到期，请输入新卡密。', true);
      return;
    }
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor(seconds / 3600) % 24;
    const minutes = Math.floor(seconds / 60) % 60;
    remaining.textContent = `剩余 ${days} 天 ${hours} 小时 ${minutes} 分 ${seconds % 60} 秒`;
    remaining.hidden = false;
  }
  countdown = setInterval(updateRemaining, 1000);
  updateRemaining();
}

async function loadActivation() {
  try {
    const result = await chrome.runtime.sendMessage({ type: 'license:status' });
    if (typeof result?.active !== 'boolean') throw new Error('Missing license status');
    if (result.active) {
      showActivated(result.expiresAt);
    } else if (result.expiresAt !== null) {
      showActivationForm('卡密已到期，请输入新卡密。', true);
    } else {
      showActivationForm('请粘贴收到的卡密，激活后即可复制商品。');
    }
  } catch (error) {
    showStatus('读取激活状态失败，请重新打开扩展弹窗。', true);
  }
}

changeLicense.addEventListener('click', () => {
  activationForm.hidden = false;
  changeLicense.hidden = true;
  licenseCard.focus();
});

activationForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  activateButton.disabled = true;
  try {
    const result = await chrome.runtime.sendMessage({ type: 'license:activate', card: licenseCard.value });
    if (result?.ok) showActivated(result.expiresAt);
    else showStatus(result?.error || '激活失败，请重试。', true);
  } catch (error) {
    showStatus('激活失败，请重新打开扩展弹窗后重试。', true);
  } finally {
    activateButton.disabled = false;
  }
});

loadActivation();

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
