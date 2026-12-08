import type { ThemeId } from './ui.config';

export type GuideGestureId =
  | 'fist'
  | 'open'
  | 'push'
  | 'spread'
  | 'swipe'
  | 'fingers';

export interface GuideItem {
  id: GuideGestureId;
  /** 主提示，保持短、显眼。 */
  label: string;
  /** 第二行解释，手机上可以隐藏。 */
  detail: string;
}

export interface ThemeGuide {
  title: string;
  subtitle: string;
  items: GuideItem[];
}

export const THEME_GUIDES: Record<ThemeId, ThemeGuide> = {
  swords: {
    title: '万剑归宗 · 操作',
    subtitle: '握拳收剑，张手齐发；双掌前推唤出巨剑。',
    items: [
      { id: 'fist', label: '握拳', detail: '收剑成阵 · 旋转加速' },
      { id: 'open', label: '张开五指', detail: '万剑齐发 · 剑屑飞散' },
      { id: 'push', label: '双掌前推', detail: '巨剑出鞘 · 斩落' },
      { id: 'fingers', label: '1–5 指', detail: '切换阵形；并拢/张开改变开合' },
      { id: 'spread', label: '双手拉开', detail: '剑域扩张 · 远剑拉近' },
      { id: 'swipe', label: '快速挥手', detail: '剑气弧光 · 银白拖尾' },
    ],
  },
  revival: {
    title: '万物复苏 · 操作',
    subtitle: '手指数决定花种，张手让整片花海盛放。',
    items: [
      { id: 'fist', label: '握拳', detail: '百花含苞 · 暖金收拢' },
      { id: 'open', label: '张开五指', detail: '百花齐放 · 花瓣层叠展开' },
      { id: 'fingers', label: '1–5 指', detail: '切换花种；并拢/张开改变花冠' },
      { id: 'push', label: '双掌前推', detail: '花海放大 · 花瓣纹理显现' },
      { id: 'spread', label: '双手拉开', detail: '花田铺满全屏' },
      { id: 'swipe', label: '快速挥手', detail: '落英缤纷 · 花粉光尘' },
    ],
  },
  interstellar: {
    title: '星际穿越 · 操作',
    subtitle: '双手前推进入星系，手指数聚焦不同行星。',
    items: [
      { id: 'fist', label: '握拳', detail: '引力坍缩 · 行星加速绕流' },
      { id: 'open', label: '张开五指', detail: '星环扩散 · 深空点亮' },
      { id: 'fingers', label: '1–5 指', detail: '聚焦行星；并拢/张开改变轨道' },
      { id: 'push', label: '双掌前推', detail: '跃迁放大 · 行星细节显现' },
      { id: 'spread', label: '双手拉开', detail: '展开完整太阳系' },
      { id: 'swipe', label: '快速挥手', detail: '星轨拉丝 · 局部跃迁' },
    ],
  },
};

const FINGER_ACTIONS: Record<ThemeId, readonly string[]> = {
  swords: ['一字剑阵', '螺旋剑阵', '穹顶剑阵', '剑墙', '剑暴'],
  revival: ['桃花', '樱花', '百合', '彼岸花', '牡丹'],
  interstellar: ['水星', '火星', '地球', '土星', '木星'],
};

export function getFingerActionLabel(
  theme: ThemeId,
  fingerCount: number,
): string | null {
  if (fingerCount < 1 || fingerCount > 5) {
    return null;
  }

  return FINGER_ACTIONS[theme][fingerCount - 1] ?? null;
}
