// 弹层管理：所有 overlay 共用一个 Esc 关闭栈（后开的先关）
const escStack = [];
let escBound = false;

function bindEsc() {
  if (escBound) return;
  escBound = true;
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || escStack.length === 0) return;
    e.preventDefault();
    const top = escStack[escStack.length - 1];
    top();
  });
}

/**
 * 打开一个遮罩弹层
 * @param {HTMLElement} content 内容节点
 * @param {{className?: string, onClose?: Function, closeOnBackdrop?: boolean}} opts
 */
export function openOverlay(content, opts = {}) {
  bindEsc();
  const { className = '', onClose = null, closeOnBackdrop = true } = opts;
  const overlay = document.createElement('div');
  overlay.className = `overlay ${className}`.trim();
  overlay.append(content);

  const prevFocus = document.activeElement;
  let closed = false;
  let closedResolve;
  const closedPromise = new Promise((res) => (closedResolve = res));

  const close = (result) => {
    if (closed) return;
    closed = true;
    const idx = escStack.indexOf(closeBound);
    if (idx >= 0) escStack.splice(idx, 1);
    overlay.classList.add('is-closing');
    setTimeout(() => {
      overlay.remove();
      try {
        prevFocus?.focus?.({ preventScroll: true });
      } catch {
        /* ignore */
      }
      onClose?.(result);
      closedResolve(result);
    }, 210);
  };
  const closeBound = () => close();
  escStack.push(closeBound);

  overlay.addEventListener('pointerdown', (e) => {
    if (e.target === overlay && closeOnBackdrop) close();
  });

  (document.getElementById('modal-root') || document.body).append(overlay);

  // 自动聚焦第一个可交互元素
  setTimeout(() => {
    if (closed) return;
    const target = content.querySelector('[autofocus]') || content.querySelector('input:not([type=hidden]), textarea, button');
    try {
      target?.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
  }, 80);

  return { overlay, content, close, closed: closedPromise };
}

/** 生成带标题和关闭按钮的弹层面板 */
export function makeSheet({ title, subtitle = '', wide = false, onClose = null }) {
  const sheet = document.createElement('div');
  sheet.className = `sheet${wide ? ' is-wide' : ''}`;
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', title || '弹窗');

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'sheet-close';
  closeBtn.setAttribute('aria-label', '关闭');
  closeBtn.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  const header = document.createElement('div');
  const h = document.createElement('h2');
  h.className = 'sheet-title';
  h.textContent = title;
  header.append(h);
  if (subtitle) {
    const p = document.createElement('p');
    p.className = 'sheet-sub';
    p.textContent = subtitle;
    header.append(p);
  }
  const body = document.createElement('div');
  body.className = 'sheet-body';

  sheet.append(closeBtn, header, body);
  return { sheet, body, closeBtn, header, titleEl: h, onClose };
}

/** 处理异步操作按钮的忙碌态 */
export function setBusy(btn, busy, busyText = null) {
  if (!btn) return;
  btn.classList.toggle('is-busy', busy);
  btn.disabled = !!busy;
  if (busyText) {
    if (!btn.dataset.idleHtml) btn.dataset.idleHtml = btn.innerHTML;
    btn.innerHTML = `<span class="spinner"></span><span class="btn-label">${busyText}</span>`;
  } else if (btn.dataset.idleHtml) {
    btn.innerHTML = btn.dataset.idleHtml;
  }
}
