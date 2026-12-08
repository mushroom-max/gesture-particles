import type { SafeAreaInsets } from '../config';

/**
 * 通过一个不可见探针读取 env(safe-area-inset-*)，比直接读 CSS 变量更可靠。
 * 只在窗口尺寸变化或初始化时调用。
 */
export function readSafeAreaInsets(): SafeAreaInsets {
  const probe = document.createElement('div');

  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = [
    'position: fixed',
    'top: 0',
    'left: 0',
    'width: 0',
    'height: 0',
    'visibility: hidden',
    'pointer-events: none',
    'padding-top: env(safe-area-inset-top, 0px)',
    'padding-right: env(safe-area-inset-right, 0px)',
    'padding-bottom: env(safe-area-inset-bottom, 0px)',
    'padding-left: env(safe-area-inset-left, 0px)',
  ].join(';');

  document.body.append(probe);

  const style = getComputedStyle(probe);
  const insets: SafeAreaInsets = {
    top: Number.parseFloat(style.paddingTop) || 0,
    right: Number.parseFloat(style.paddingRight) || 0,
    bottom: Number.parseFloat(style.paddingBottom) || 0,
    left: Number.parseFloat(style.paddingLeft) || 0,
  };

  probe.remove();
  return insets;
}
