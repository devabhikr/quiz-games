import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { builtinHosts, hostSpots } from './draw/hosts';
import { fixProject, hostShows, hostsWithCopy, setHostInBlock, type QuizProject, type Speaker } from './model';
import { drawFrame } from './render';
import { startProject, startShort } from './starters';
import { buildTimeline } from './timeline';
import { fakeCanvas, fakeCtx } from './testing/fakeCanvas';
import { HostHere, HostWhere } from './editor/HostPlaces';

const assets = { images: new Map(), hosts: builtinHosts(fakeCanvas, 0.5), makeCanvas: fakeCanvas } as never;
const noop = () => {};

const withShow = (p: QuizProject, who: Speaker, show: 'all' | 'intro' | 'some' | 'none', blocks?: string[]): QuizProject => ({
  ...p,
  hosts: { ...p.hosts, [who]: { ...p.hosts[who], show, ...(blocks ? { blocks } : {}) } },
});

/** Which hosts were drawn in each block, sampled through the whole video. */
function drawnIn(p: QuizProject) {
  const tl = buildTimeline(p);
  const seen = p.blocks.map(() => new Set<Speaker>());
  const [w, h] = p.format === 'short' ? [540, 960] : [960, 540];
  for (let t = 0.05; t < tl.duration; t += 0.5) {
    drawFrame(fakeCtx().c, p, tl, assets, t, 0.5, () => [fakeCanvas(w, h), fakeCanvas(w, h)]);
    // Skip the change between blocks, where the block before still shows for a moment.
    const i = tl.spans.findIndex((s) => t >= s.start + 0.8 && t < s.end);
    if (i < 0) continue;
    if (hostSpots.zubo) seen[i].add('zubo');
    if (hostSpots.dinko) seen[i].add('dinko');
  }
  return seen;
}

describe('Where the hosts show', () => {
  it('shows both hosts in the whole video by default', () => {
    const p = startProject('x', 'gk4', true);
    const seen = drawnIn(p);
    const round = p.blocks.findIndex((b) => b.template === 'gk4');
    expect([...seen[round]].sort()).toEqual(['dinko', 'zubo']);
    p.blocks.forEach((_, i) => expect(hostShows(p, 'zubo', i)).toBe(true));
  });

  it('Hidden: that host is never drawn, the other one still is', () => {
    const p = withShow(startProject('x', 'tf', true), 'dinko', 'none');
    const seen = drawnIn(p);
    expect(seen.some((s) => s.has('dinko'))).toBe(false);
    expect(seen.some((s) => s.has('zubo'))).toBe(true);
  });

  it.each(['long', 'short'])('Intro only (%s): the host shows in the intros and nowhere else', (kind) => {
    const base = kind === 'short' ? startShort('s', 'animal', true) : startProject('x', 'animal', true);
    // A Short has no intro of its own; give it one so there is somewhere to show.
    const p0 = kind === 'short' ? { ...base, blocks: [startProject('y', 'animal', true).blocks.find((b) => b.template === 'intro')!, ...base.blocks] } : base;
    const p = withShow(p0, 'zubo', 'intro');
    const seen = drawnIn(p);
    p.blocks.forEach((b, i) => {
      if (b.template === 'intro') expect(seen[i].has('zubo'), `${b.template}`).toBe(true);
      // The channel intro counts as an intro too.
      else if (b.template !== 'sting') expect(seen[i].has('zubo'), `${b.template}`).toBe(false);
    });
  });

  it('Picked blocks: only in the ticked ones', () => {
    const p0 = startProject('x', 'emoji', true);
    const round = p0.blocks.findIndex((b) => b.template === 'emoji');
    const p = withShow(p0, 'dinko', 'some', [p0.blocks[round].id]);
    const seen = drawnIn(p);
    p.blocks.forEach((b, i) => expect(seen[i].has('dinko'), b.template).toBe(i === round));
  });

  it('the switch for both still hides them all', () => {
    const p = startProject('x', 'gk4', true);
    const seen = drawnIn({ ...p, hosts: { ...p.hosts, on: false } });
    expect(seen.every((s) => s.size === 0)).toBe(true);
  });

  it('a tick in one block switches to Picked blocks and keeps the others', () => {
    const p = startProject('x', 'gk4', true);
    const off = p.blocks[1].id;
    const q = setHostInBlock(p, 'zubo', off, false);
    expect(q.hosts.zubo.show).toBe('some');
    expect(q.hosts.zubo.blocks).toEqual(p.blocks.filter((b) => b.id !== off).map((b) => b.id));
    expect(hostShows(q, 'zubo', 1)).toBe(false);
    expect(hostShows(q, 'dinko', 1)).toBe(true);
    const back = setHostInBlock(q, 'zubo', off, true);
    p.blocks.forEach((_, i) => expect(hostShows(back, 'zubo', i)).toBe(true));
  });

  it('a copied block shows the same hosts', () => {
    const p = withShow(startProject('x', 'gk4', true), 'zubo', 'some', ['a']);
    expect(hostsWithCopy(p.hosts, 'a', 'b').zubo.blocks).toEqual(['a', 'b']);
    expect(hostsWithCopy(p.hosts, 'c', 'd').zubo.blocks).toEqual(['a']);
  });

  it('keeps the choice when a saved video is opened again', () => {
    const p = withShow(startProject('x', 'gk4', true), 'dinko', 'some', ['a']);
    const back = fixProject(JSON.parse(JSON.stringify(p)));
    expect(back.hosts.dinko.show).toBe('some');
    expect(back.hosts.dinko.blocks).toEqual(['a']);
    expect(back.hosts.zubo.show).toBeUndefined();
    const odd = fixProject(JSON.parse(JSON.stringify(withShow(p, 'zubo', 'weird' as never))));
    expect(odd.hosts.zubo.show).toBeUndefined();
  });

  it('Video settings lists the four choices per host, and block ticks with Picked blocks', () => {
    const p = startProject('x', 'gk4', true);
    let html = renderToStaticMarkup(createElement(HostWhere, { p, update: noop }));
    for (const w of ['Whole video', 'Intro only', 'Picked blocks', 'Hidden']) expect(html).toContain(w);
    expect(html).not.toContain('type="checkbox"');
    html = renderToStaticMarkup(createElement(HostWhere, { p: withShow(p, 'zubo', 'some', [p.blocks[0].id]), update: noop }));
    expect(html.match(/type="checkbox"/g)).toHaveLength(p.blocks.length);
  });

  it('each block has a tick per host', () => {
    const p = withShow(startProject('x', 'gk4', true), 'dinko', 'none');
    const html = renderToStaticMarkup(createElement(HostHere, { p, block: p.blocks[1], index: 1, update: noop }));
    expect(html).toContain('Zubo in this block');
    expect(html).toMatch(/aria-checked="false"[^>]*><span class="toggle-knob"><\/span>Dinko in this block/);
  });
});
