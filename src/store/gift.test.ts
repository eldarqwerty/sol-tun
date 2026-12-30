import { describe, expect, it } from 'vitest';
import { NAME_MAX, pack, SAY_MAX, unpack, type Gift } from './gift';

const g: Gift = { to: 'Әйгерім', by: 'Данияр', say: 'С днём рождения!\nПусть небо будет ясным 🌙', birth: true };

describe('подарок в ссылке', () => {
  it('туда и обратно, с казахскими буквами, строками и эмодзи', () => {
    expect(unpack(pack(g))).toEqual(g);
    expect(unpack(pack({ to: '', by: '', say: '', birth: false }))).toEqual({ to: '', by: '', say: '', birth: false });
    expect(pack(g)).toMatch(/^[\w-]+$/);
  });
  it('испорченная ссылка это не подарок', () => {
    for (const bad of [null, '', '!!', 'abc', '====', pack(g).slice(0, 5), 'A'.repeat(7000), btoa('9\na\nb\nc')]) expect(unpack(bad), String(bad)).toBeNull();
  });
  it('длинное режется, управляющие знаки уходят', () => {
    const r = unpack(pack({ to: 'Я'.repeat(99), by: '\u202eА\u0007 \n Б', say: '👨‍👩‍👧'.repeat(300), birth: true }))!;
    expect(r.to).toHaveLength(NAME_MAX);
    expect(r.by).toBe('А Б');
    expect([...new Intl.Segmenter().segment(r.say)]).toHaveLength(SAY_MAX);
  });
});
