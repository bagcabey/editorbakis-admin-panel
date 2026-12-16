'use client';

import { useLayoutEffect } from 'react';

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

function decorateFields(root: ParentNode): void {
  root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(FIELD_SELECTOR).forEach((control, index) => {
    if (!control.id) control.id = `eb-${slug(labelFor(control))}-${index + 1}`;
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
  useLayoutEffect(() => {
    decorateFields(document);
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) decorateFields(node as Element);
        });
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  return null;
}
