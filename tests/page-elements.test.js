const test = require('node:test');
const assert = require('node:assert/strict');
const PageElements = require('../js/page-elements.js');
const { assertDeepClose, measure } = require('./helpers.js');

test('displayToUserMatrix is identity for an unrotated page at the origin', () => {
    assertDeepClose(PageElements.displayToUserMatrix([1, 0, 0, -1, 0, 300], 300), [1, 0, 0, 1, 0, 0]);
});

test('displayToUserMatrix undoes a 90 degree page rotation', () => {
    // Viewport transform pdf.js untuk halaman 200x300 dengan /Rotate 90.
    assertDeepClose(PageElements.displayToUserMatrix([0, 1, 1, 0, 0, 0], 200), [0, 1, -1, 0, 200, 0]);
});

test('text element puts one baseline per line', () => {
    const element = { type: 'text', x: 10, y: 20, text: 'Hello\nWorld', fontSize: 10, color: '#000000' };
    assertDeepClose(PageElements.primitives(element, measure), [
        { kind: 'text', x: 10, y: 30, text: 'Hello', size: 10, color: '#000000' },
        { kind: 'text', x: 10, y: 42, text: 'World', size: 10, color: '#000000' },
    ]);
});

test('line element strokes from its start point to its end point', () => {
    const element = { type: 'line', x: 10, y: 20, w: 30, h: -5, color: '#112233', strokeWidth: 2 };
    assertDeepClose(PageElements.primitives(element, measure), [
        { kind: 'stroke', points: [[10, 20], [40, 15]], closed: false, cap: 'butt', color: '#112233', width: 2 },
    ]);
});

test('svgPath closes closed strokes', () => {
    assert.equal(PageElements.svgPath({ points: [[0, 0], [10, 0], [10, 5]], closed: true }), 'M 0 0 L 10 0 L 10 5 Z');
});

test('svgPath turns a single point into a dot', () => {
    assert.equal(PageElements.svgPath({ points: [[3, 4]], closed: false }), 'M 3 4 L 3 4');
});

test('hexToRgb converts a CSS hex color to 0..1 channels', () => {
    assertDeepClose(PageElements.hexToRgb('#ff8000'), [1, 128 / 255, 0]);
});
