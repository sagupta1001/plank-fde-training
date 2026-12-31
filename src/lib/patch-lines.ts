import {
  applySpecPatch,
  getByPath,
  parseSpecStreamLine,
  type Spec,
} from '@json-render/core';

/**
 * Rewrites the patches that insert into a list. By the standard, adding at an
 * index moves the later items up, and so the model writes it. useUIStream
 * overwrites the item instead, which would delete a field from a form. The
 * lines that this returns replace the whole list, which both read the same way.
 *
 * It follows the page as it changes, so pass it every line, in order.
 */
export function createPatchFixer(page?: Spec): (line: string) => string {
  const spec: Spec = structuredClone(page ?? { root: '', elements: {} });

  return (line) => {
    const patch = parseSpecStreamLine(line);
    if (!patch?.path) return line;

    const [, parent, index] = /^(.*)\/(\d+)$/.exec(patch.path) ?? [];
    const list = parent ? getByPath(spec, parent) : undefined;
    const inserts =
      ['add', 'move', 'copy'].includes(patch.op) &&
      Array.isArray(list) &&
      Number(index) < list.length;

    try {
      applySpecPatch(spec, patch);
    } catch {
      // A failed test operation. The browser skips those.
      return line;
    }
    if (!inserts) return line;

    const lines: object[] = [
      { op: 'replace', path: parent, value: getByPath(spec, parent) },
    ];
    if (patch.op === 'move') lines.unshift({ op: 'remove', path: patch.from });
    return lines.map((each) => JSON.stringify(each)).join('\n');
  };
}
