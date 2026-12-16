'use client';

import { useEffect } from 'react';

const FIELD_SELECTOR = 'input, select, textarea';

function slug(value: string): string {
  const normalized = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'field';
}

function labelFor(control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): string {
  return control.closest('label')?.textContent?.trim()
    || control.getAttribute('aria-label')
    || control.getAttribute('placeholder')
    || control.getAttribute('type')
    || control.tagName.toLowerCase();
}

type FormControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

let generatedFieldSequence = 0;

function controlsWithin(root: ParentNode | Node): FormControl[] {
  const controls: FormControl[] = [];
  if (root instanceof HTMLInputElement || root instanceof HTMLSelectElement || root instanceof HTMLTextAreaElement) {
    controls.push(root);
  }
  if ('querySelectorAll' in root) {
    root.querySelectorAll<FormControl>(FIELD_SELECTOR).forEach((control) => controls.push(control));
  }
  return controls;
}

function decorateFields(root: ParentNode | Node): void {
  controlsWithin(root).forEach((control) => {
    if (!control.id) {
      generatedFieldSequence += 1;
      control.id = `eb-${slug(labelFor(control))}-${generatedFieldSequence}`;
    }
    if (!control.name) control.name = control.id;
    const label = control.closest('label');
    if (label && !label.htmlFor) label.htmlFor = control.id;
  });
}

/**
 * The workspace UI is owned by another workstream. This isolated enhancer
 * supplies stable form identifiers without changing its render tree, so it
 * cannot participate in React hydration.
 */
export default function FormFieldAttributes() {
  useEffect(() => {
    let disposed = false;
    let frameId: number | null = null;
    const pendingRoots = new Set<Node>();

    const flush = () => {
      frameId = null;
      if (disposed) return;
      const roots = [...pendingRoots];
      pendingRoots.clear();
      roots.forEach((root) => decorateFields(root));
    };

    const schedule = (root: Node) => {
      pendingRoots.add(root);
      if (frameId === null) frameId = window.requestAnimationFrame(flush);
    };

    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) schedule(node);
        });
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });

    // Wait for the first post-hydration frame before touching server-rendered controls.
    schedule(document);

    return () => {
      disposed = true;
      observer.disconnect();
      pendingRoots.clear();
      if (frameId !== null) window.cancelAnimationFrame(frameId);
    };
  }, []);

  return null;
}
