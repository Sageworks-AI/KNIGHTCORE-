/* Sets the times of the rules beside the times of a body, for every knight and every cut.
 *   node tools/compare-clocks.js          tables in Markdown, as they stand in docs/10-connected-body.md
 * Rules: basicOf and strikeOf of roster.js. Body: cutClock and leapOf of core/knight-bodies.js. It changes nothing.
 */
import { pathToFileURL } from 'node:url';
import { airTime } from '../core/body.js';
import { clocksOf, cutClock, leapOf } from '../core/knight-bodies.js';
import { BASICS, CHAINS, KNIGHTS, STYLE, basicOf, statsOf, strikeOf } from '../core/roster.js';

/** One line for every cut: seconds until it lands and until it is over, by the rules and by the body. */
export const cutsOfAll = () => KNIGHTS.flatMap(d => [...STYLE[d.id].basics.map(b => [BASICS[b].name, basicOf(d, b)]), ...CHAINS[d.id].beats.map((b, i) => [`Chain, ${i + 1}`, strikeOf(d, i)])]
  .map(([name, sk]) => { const c = sk.cuts[0], B = cutClock(d.id, c); return { id:d.id, knight:d.name, name, leap:!!sk.leap, wind:sk.wind, time:sk.time, lands:B.lands, whole:B.whole, times:B.whole / sk.time, body:B }; }));
export const leapsOfAll = () => KNIGHTS.map(d => { const L = leapOf(d.id), [far, over] = statsOf(d).burst, leaps = CHAINS[d.id].beats.filter(b => b.leap).map(b => b.leap), J = leaps.length ? leaps.reduce((a, b) => a.h > b.h ? a : b) : null; return { id:d.id, knight:d.name, ...L, rule:J && { high:J.h, air:J.to - J.from, falls:airTime(J.h) }, far, over, step:clocksOf(d.id).foot(far / 2), short:clocksOf(d.id).foot(0.6) }; });

const s = v => v.toFixed(2), row = a => `| ${a.join(' | ')} |`, table = (head, rows) => [row(head), row(head.map((_, i) => i < 1 ? '---' : '--:')), ...rows.map(row)].join('\n');
export function tables() {
  const C = cutsOfAll(), most = C.reduce((a, b) => Math.abs(Math.log(a.times)) > Math.abs(Math.log(b.times)) ? a : b), J = leapsOfAll();
  return { most, cuts:table(['Knight and cut', 'Lands, rules', 'Lands, body', 'Over, rules', 'Over, body', 'Body to rules'], C.map(c => [`${c.knight}, ${c.name.toLowerCase()}`, s(c.wind), s(c.lands), s(c.time), s(c.whole), `${s(c.times)} times`])),
    leaps:table(['Knight', 'Jump, rules', 'Jump, body', 'Legs fold', 'Longest rush, rules', 'The same, body', 'Step of 0.6 m'], J.map(j => [j.knight, j.rule ? `${s(j.rule.high)} m in ${s(j.rule.air)} s` : 'none', `${s(j.high)} m in ${s(j.air)} s`, `${Math.round(j.fold * 180 / Math.PI)}°`, `${s(j.far)} m in ${s(j.over)} s`, `${s(j.step)} s a foot`, `${s(j.short)} s`])) };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) { const t = tables(); console.log(`${t.cuts}\n\nThey differ most in ${t.most.knight}'s ${t.most.name.toLowerCase()}: ${s(t.most.time)} s by the rules, ${s(t.most.whole)} s by the body.\n\n${t.leaps}`); }
