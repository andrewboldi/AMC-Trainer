/**
 * Tests for the DOM loop in renderLatexInContainer: which images it replaces, with what, and
 * which it leaves alone. The per-image decision itself (typesetAlt) is covered in katex.test.ts;
 * this file covers what only a DOM can show -- that the loop passes `latexcenter` through, swaps
 * the right node, and leaves the wiki's own image where typesetAlt says to.
 */
import { describe, it, expect, beforeAll, afterAll } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import katex from 'katex';
import { renderLatexInContainer, stripDelimiters } from './katex';

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

const img = (cls: string, alt: string, src = `https://example.test/${cls}.png`) =>
	`<img src="${src}" class="${cls}" alt="${alt}">`;

function render(html: string): HTMLElement {
	const container = document.createElement('div');
	container.innerHTML = html;
	renderLatexInContainer(container);
	return container;
}

// Asymptote source with no characters KaTeX rejects, so KaTeX typesets it as math if asked to --
// the case that replaced real diagrams with italic code (see katex.test.ts for real corpus alts).
const ASY = '[asy] size(5cm); draw((0,0)--(3,3)--(3,0)--cycle); [/asy]';

describe('renderLatexInContainer', () => {
	it('uses an alt KaTeX would accept as math, so the tests below can catch the bug', () => {
		const { latex, displayMode } = stripDelimiters(ASY, true);
		expect(() => katex.renderToString(latex, { throwOnError: true, displayMode, output: 'html' })).not.toThrow();
	});

	it('leaves an Asymptote diagram as the wiki image, text around it intact', () => {
		const container = render(`<p>before ${img('latexcenter', ASY)} after</p>`);
		const diagram = container.querySelector('img.latexcenter');
		expect(diagram).not.toBeNull();
		expect(diagram?.getAttribute('src')).toBe('https://example.test/latexcenter.png');
		expect(container.querySelector('.katex-rendered')).toBeNull();
		expect(container.querySelector('p')?.textContent).toBe('before  after');
	});

	it('replaces inline math with an inline KaTeX span in the same place', () => {
		const container = render(`<p>a ${img('latex', '$3$')} b</p>`);
		const span = container.querySelector('span.katex-rendered');
		expect(span).not.toBeNull();
		expect(span?.innerHTML).toContain('class="katex"');
		expect(container.querySelector('img')).toBeNull();
		expect(container.querySelector('p')?.firstChild?.textContent).toBe('a ');
		expect(container.querySelector('p')?.lastChild?.textContent).toBe(' b');
	});

	it('typesets a latexcenter image as a display block but the same alt on a latex image inline', () => {
		const alt = 'x^2 + y^2 = z^2';
		expect(render(img('latexcenter', alt)).querySelector('div.katex-rendered.katex-display-block')).not.toBeNull();
		const inline = render(img('latex', alt));
		expect(inline.querySelector('span.katex-rendered')).not.toBeNull();
		expect(inline.querySelector('.katex-display-block')).toBeNull();
	});

	it('keeps an image KaTeX cannot typeset', () => {
		const prose = String.raw`Manually, we can find \( D_1 = 10 \), and so \[ x = 1 \] follows.`;
		const container = render(img('latexcenter', prose));
		expect(container.querySelector('img.latexcenter')).not.toBeNull();
		expect(container.querySelector('.katex-rendered')).toBeNull();
	});

	it('replaces only the images it typeset, in order', () => {
		const container = render(`<p>${img('latex', '$3$')}${img('latexcenter', ASY)}${img('latex', '$4$')}</p>`);
		const kinds = [...container.querySelectorAll('p > *')].map((el) => (el.tagName === 'IMG' ? 'img' : 'math'));
		expect(kinds).toEqual(['math', 'img', 'math']);
	});

	it('skips images with no alt', () => {
		const container = render('<p><img src="https://example.test/a.png" class="latex"></p>');
		expect(container.querySelector('img.latex')).not.toBeNull();
	});
});
