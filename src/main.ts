import './styles.css';
import { App } from './app';

// 移动端浏览器（尤其 iOS Safari）的双指缩放手势。
// CSS 的 touch-action: none 已覆盖大部分场景，这里作为补充。
const blockGesture = (event: Event): void => {
  event.preventDefault();
};

for (const type of ['gesturestart', 'gesturechange', 'gestureend'] as const) {
  document.addEventListener(type, blockGesture, { passive: false });
}

const root = document.querySelector<HTMLElement>('#app');

if (!root) {
  throw new Error('App root #app was not found.');
}

try {
  new App(root);
  document.documentElement.classList.add('is-ready');
} catch (error) {
  console.error('[main] Failed to initialize the app.', error);

  const gate = root.querySelector<HTMLElement>('[data-gate]');
  if (gate) {
    gate.hidden = false;
    gate.textContent = '页面初始化失败，请刷新重试。';
  }
}
