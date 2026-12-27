/* Packs in the address of a page: ?packs=first-pack@1.0.0,another. A name is a folder in examples/, and the page reads pack.js in it, whose default export is what definePack gave back (core/packs.js).
 *   const { packs, said, query } = await packsIn(new URLSearchParams(location.search));      // query: the same again, to put in a link. said: what is wrong, in words, or ''
 * Only a plain name of a folder here is read, never an address, so a link can bring no code from anywhere else.
 */
export async function packsIn(asked) {
  const packs = [], names = [], wrong = [];
  for (const part of (asked.get('packs') || '').split(',').filter(Boolean).slice(0, 8)) {
    const [name, version] = part.split('@'); if (!/^[a-z0-9-]{1,40}$/.test(name)) { wrong.push('A pack in this link has a name that is no folder here.'); continue; }
    try {
      const p = (await import(`../examples/${name}/pack.js`)).default; if (packs.includes(p)) continue; if (version && version !== p.version) { wrong.push(`This link was made with ${name} ${version}, and here is ${p.version}, so the fight may go another way.`); } packs.push(p); names.push(`${name}@${p.version}`);
    } catch (e) { wrong.push(/^The pack /.test(e.message) ? e.message : `The pack "${name}" of this link is not here. It should be in examples/${name}/pack.js.`); }
  }
  return { packs, said:wrong.join(' '), query:names.join(',') };
}
