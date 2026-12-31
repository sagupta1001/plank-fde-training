import type { Spec, UIElement } from '@json-render/core';

/**
 * A page of the model, made safe to draw and to send back for an edit.
 *
 * It drops every `watch`, which runs an action when state changes. A title that
 * someone typed could talk the model into one that files requests by itself, so
 * an action must only ever come from a press. It also repairs the elements that
 * would break the page, or make the server refuse an edit.
 */
export function safeSpec(spec: Spec): Spec {
  const elements: Record<string, UIElement> = {};
  for (const [key, element] of Object.entries(spec.elements ?? {})) {
    if (typeof element?.type !== 'string') continue;
    const safe = { ...element };
    delete safe.watch;
    safe.props ??= {};
    if (!Array.isArray(safe.children)) safe.children = [];
    elements[key] = safe;
  }
  return { ...spec, elements };
}
