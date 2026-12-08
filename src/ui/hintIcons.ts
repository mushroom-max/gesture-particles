import type { GuideGestureId } from '../config/gestureGuide.config';

function icon(paths: string): string {
  return `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
}

/**
 * 操作指南用的线性图标。刻意画得比旧版更大、更明确，
 * 手机上也能一眼看出是“握拳 / 张手 / 前推 / 拉开 / 挥手 / 手指数”。
 */
export const GUIDE_ICONS: Record<GuideGestureId, string> = {
  fist: icon(`
    <path d="M9.4 15.2V10a2.1 2.1 0 0 1 4.2 0v4.1" />
    <path d="M13.6 14V8.2a2.1 2.1 0 0 1 4.2 0V14" />
    <path d="M17.8 14V9a2.1 2.1 0 0 1 4.2 0v7.4" />
    <path d="M22 16.4v-4a1.9 1.9 0 0 1 3.8 0v7.2c0 4.5-3 7.4-7.4 7.4h-2.2c-2.8 0-4.5-1.2-5.9-3.5l-3.6-5.7a2 2 0 0 1 3.2-2.3l2.5 2.7" />
    <path d="M9.4 22.6 7.6 20.2a2 2 0 0 0-3.2 2.3l3.7 5" opacity=".45" />
  `),
  open: icon(`
    <path d="M16 27c-4.8 0-7.6-2.8-7.6-7V10.6a1.9 1.9 0 0 1 3.8 0V15" />
    <path d="M12.2 14V8.1a1.9 1.9 0 0 1 3.8 0V14" />
    <path d="M16 13.8V6.9a1.9 1.9 0 0 1 3.8 0v6.9" />
    <path d="M19.8 14V9a1.9 1.9 0 0 1 3.8 0v9" />
    <path d="M23.6 15.2V12a1.8 1.8 0 0 1 3.6 0v8c0 4.2-2.8 7-7.2 7" />
    <path d="M9.6 20.5c-1.4-1.2-2.8-1-3.5.3-.7 1.4-.1 2.8 1.2 4.2l2.3 2" opacity=".45" />
  `),
  push: icon(`
    <path d="M6.5 14.2V8.9a1.7 1.7 0 0 1 3.4 0v4.3" />
    <path d="M9.9 13.1V7.4a1.7 1.7 0 0 1 3.4 0v5.7" />
    <path d="M13.3 13.2V9.1a1.7 1.7 0 0 1 3.4 0v6.5" />
    <path d="M16.7 15.6v-3.4a1.6 1.6 0 0 1 3.2 0v6.3c0 3.7-2.4 6.1-6 6.1h-1.7c-2.2 0-3.7-1-4.7-2.8l-2.7-4.7a1.7 1.7 0 0 1 2.8-1.8l2 2.2" />
    <path d="M24.4 16h4.2M26.4 13.8 28.8 16l-2.4 2.2" />
    <path d="M4.6 5.2h22.8" opacity=".35" />
  `),
  spread: icon(`
    <path d="M9.4 12.2V8.6a1.6 1.6 0 0 1 3.2 0v3.6" />
    <path d="M12.6 11.3V7a1.6 1.6 0 0 1 3.2 0v4.3" />
    <path d="M15.8 11.4V8a1.6 1.6 0 0 1 3.2 0v5" />
    <path d="M19 13.2v-2.8a1.5 1.5 0 0 1 3 0v5.4c0 3.3-2.2 5.4-5.4 5.4h-1.5c-2 0-3.4-.9-4.3-2.6l-2.5-4.3a1.5 1.5 0 0 1 2.6-1.5l1.7 2" />
    <path d="M6.2 6.2 2.8 9.6M2.8 6.2v3.4h3.4" />
    <path d="M25.8 25.8l3.4-3.4M29.2 25.8v-3.4h-3.4" />
    <path d="M25.8 6.2l3.4 3.4M29.2 6.2v3.4h-3.4" opacity=".45" />
  `),
  swipe: icon(`
    <path d="M4.2 11.2h11.2M4.2 16h7.4M4.2 20.8h9.4" opacity=".4" />
    <path d="M14.4 13.6h12.4M23.6 9.8l4.2 3.8-4.2 3.8" />
    <path d="M18.2 23.2c4.4 2.2 8.8 1 12.2-3.4" opacity=".55" />
  `),
  fingers: icon(`
    <path d="M9.8 27c-3.8 0-6-2.2-6-5.8v-6.6a1.6 1.6 0 0 1 3.2 0v4.2" />
    <path d="M7 14.8V9.6a1.7 1.7 0 0 1 3.4 0v5.1" />
    <path d="M10.4 14.6V7.4a1.7 1.7 0 0 1 3.4 0v7.2" />
    <path d="M13.8 14.6V6.2a1.7 1.7 0 0 1 3.4 0v8.4" />
    <path d="M17.2 14.8V8a1.7 1.7 0 0 1 3.4 0v9.2" />
    <path d="M20.6 17v-3.2a1.6 1.6 0 0 1 3.2 0v7c0 4-2.6 6.2-6.4 6.2" />
    <circle cx="7.4" cy="7.2" r="1.2" fill="currentColor" stroke="none" />
    <circle cx="11" cy="5.4" r="1.2" fill="currentColor" stroke="none" opacity=".8" />
    <circle cx="14.6" cy="4.2" r="1.2" fill="currentColor" stroke="none" opacity=".65" />
    <circle cx="18.2" cy="5" r="1.2" fill="currentColor" stroke="none" opacity=".5" />
    <circle cx="21.8" cy="6.8" r="1.2" fill="currentColor" stroke="none" opacity=".35" />
  `),
};
