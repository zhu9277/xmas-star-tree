// 轻提示（顶部/底部胶囊 toast）
export function toast(message, { type = 'info', duration = 2800 } = {}) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const node = document.createElement('div');
  node.className = `toast${type === 'error' ? ' is-error' : ''}`;
  node.textContent = message;
  root.append(node);
  // 最多同时显示 3 条
  while (root.children.length > 3) root.firstElementChild.remove();
  setTimeout(() => {
    node.classList.add('is-leaving');
    setTimeout(() => node.remove(), 320);
  }, duration);
}
