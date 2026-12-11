// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { readPageSelection } from '../lib.js';

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  document.body.innerHTML = '';
});

describe('readPageSelection (runs inside the page)', () => {
  it('reads the selected text on the page', () => {
    document.body.innerHTML = '<p id="m">Need a website for my bakery</p>';
    const range = document.createRange();
    range.selectNodeContents(document.getElementById('m'));
    window.getSelection().addRange(range);
    expect(readPageSelection()).toBe('Need a website for my bakery');
  });

  it('reads a selection inside a text box', () => {
    document.body.innerHTML = '<textarea>Hi! Need a logo and a menu card by Friday</textarea>';
    const box = document.querySelector('textarea');
    box.focus();
    box.setSelectionRange(4, 31);
    expect(readPageSelection()).toBe('Need a logo and a menu card');
  });

  it('is empty when nothing is selected', () => {
    document.body.innerHTML = '<p>Nothing chosen</p>';
    expect(readPageSelection()).toBe('');
  });

  it('uses nothing from outside itself (the browser copies only its source into the page)', () => {
    const copy = new Function(`return (${readPageSelection.toString()})`)();
    document.body.innerHTML = '<p id="m">Copied</p>';
    const range = document.createRange();
    range.selectNodeContents(document.getElementById('m'));
    window.getSelection().addRange(range);
    expect(copy()).toBe('Copied');
  });
});
