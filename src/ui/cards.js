// 照片墙 / 祝福墙 的卡片 DOM
import { el, fmtDate } from '../core/utils.js';

/** 照片墙卡片：上方大图 + 下方昵称/日期/祝福 */
export function photoCard(photo, index, onOpen) {
  const nick = photo.nickname || '匿名';
  return el(
    'button',
    {
      class: 'photo-card',
      type: 'button',
      onclick: () => onOpen(photo.id),
      'aria-label': `查看${nick}的照片`,
      style: `animation-delay:${Math.min(index, 10) * 45}ms`,
    },
    [
      el('div', { class: 'photo-card-media' }, [
        el('img', { src: photo.url, alt: `${nick}的照片`, loading: 'lazy', decoding: 'async', draggable: false }),
        el('span', { class: 'card-pin', text: '✦', 'aria-hidden': 'true' }),
      ]),
      el('div', { class: 'photo-card-meta' }, [
        el('div', { class: 'photo-card-who' }, [
          el('span', { class: 'photo-card-name', text: nick }),
          el('span', { class: 'photo-card-date', text: fmtDate(photo.createdAt) }),
        ]),
        el('p', { class: 'photo-card-bless', text: photo.blessing || '悄悄挂了一张照片，没留话' }),
      ]),
    ]
  );
}

/** 祝福墙卡片：引号 + 祝福语 + 头像/昵称/日期 */
export function blessItem(photo, index, onOpen) {
  const nick = photo.nickname || '匿名';
  return el(
    'button',
    {
      class: 'bless-item',
      type: 'button',
      onclick: () => onOpen(photo.id),
      'aria-label': `查看${nick}的祝福和照片`,
      style: `animation-delay:${Math.min(index, 10) * 50}ms`,
    },
    [
      el('p', { class: 'bless-item-text', text: photo.blessing }),
      el('div', { class: 'bless-item-foot' }, [
        el('span', { class: 'bless-avatar' }, [
          el('img', { src: photo.url, alt: '', loading: 'lazy', decoding: 'async', draggable: false }),
        ]),
        el('span', { class: 'bless-who' }, [
          el('span', { class: 'bless-name', text: nick }),
          el('span', { class: 'bless-date', text: fmtDate(photo.createdAt) }),
        ]),
        el('span', { class: 'bless-go', text: '看照片 →', 'aria-hidden': 'true' }),
      ]),
    ]
  );
}
