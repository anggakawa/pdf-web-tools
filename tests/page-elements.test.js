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

test('signature block lays out title, signing line and name per column', () => {
    const element = {
        type: 'signature', x: 10, y: 20, w: 200, h: 100, fontSize: 10, color: '#000000', strokeWidth: 1, border: true,
        columns: [{ title: 'Dibuat', name: 'Ani' }, { title: 'Disetujui', name: 'Budi\nDirektur' }],
    };
    const line = (points, closed = false) => ({ kind: 'stroke', points, closed, cap: 'butt', color: '#000000', width: 1 });
    const text = (x, y, value) => ({ kind: 'text', x, y, text: value, size: 10, color: '#000000' });

    assertDeepClose(PageElements.primitives(element, measure), [
        line([[10, 20], [210, 20], [210, 120], [10, 120]], true),
        line([[110, 20], [110, 120]]),
        text(45, 35, 'Dibuat'),
        line([[25, 103], [95, 103]]),
        text(52.5, 113, 'Ani'),
        text(137.5, 35, 'Disetujui'),
        line([[125, 91], [195, 91]]),
        text(150, 101, 'Budi'),
        text(140, 113, 'Direktur'),
    ]);
});

test('signature block without border has no frame or column separators', () => {
    const element = {
        type: 'signature', x: 0, y: 0, w: 100, h: 100, fontSize: 10, color: '#000000', strokeWidth: 1, border: false,
        columns: [{ title: '', name: '' }, { title: '', name: '' }],
    };
    const strokes = PageElements.primitives(element, measure).filter(primitive => primitive.kind === 'stroke');
    assert.equal(strokes.length, 2);
});

test('fitColumns keeps each column as wide as before', () => {
    const element = { x: 100, w: 170, columns: [{}] };
    assert.deepEqual(PageElements.fitColumns(element, 2, 595), { x: 100, w: 340 });
});

test('fitColumns shifts the block left to stay on the page', () => {
    const element = { x: 400, w: 170, columns: [{}] };
    assert.deepEqual(PageElements.fitColumns(element, 2, 595), { x: 255, w: 340 });
});

test('fitColumns never grows the block wider than the page', () => {
    const element = { x: 100, w: 170, columns: [{}] };
    assert.deepEqual(PageElements.fitColumns(element, 5, 595), { x: 0, w: 595 });
});

test('clampOffset keeps a moved box inside the page', () => {
    const box = { x: 20, y: 30, w: 100, h: 50 };
    assert.deepEqual(PageElements.clampOffset(box, -50, 500, 595, 842), { dx: -20, dy: 500 });
    assert.deepEqual(PageElements.clampOffset(box, 600, -40, 595, 842), { dx: 475, dy: -30 });
});

test('inkFromStrokes normalizes strokes into their bounding box', () => {
    assertDeepClose(PageElements.inkFromStrokes([[[10, 20], [110, 70]], [[60, 45]]]), {
        x: 10, y: 20, w: 100, h: 50, strokes: [[[0, 0], [1, 1]], [[0.5, 0.5]]],
    });
});

test('inkFromStrokes keeps a perfectly horizontal stroke flat', () => {
    assertDeepClose(PageElements.inkFromStrokes([[[10, 20], [30, 20]]]), {
        x: 10, y: 20, w: 20, h: 0, strokes: [[[0, 0], [1, 0]]],
    });
});

test('inkPoints returns the strokes in page coordinates', () => {
    const element = { x: 10, y: 20, w: 200, h: 100, strokes: [[[0, 0], [0.5, 1]]] };
    assertDeepClose(PageElements.inkPoints(element), [[[10, 20], [110, 120]]]);
});

test('ink element draws each stroke with round caps', () => {
    const element = { type: 'ink', x: 10, y: 20, w: 200, h: 100, color: '#123456', strokeWidth: 2, strokes: [[[0, 0], [0.5, 1]]] };
    assertDeepClose(PageElements.primitives(element, measure), [
        { kind: 'stroke', points: [[10, 20], [110, 120]], closed: false, cap: 'round', color: '#123456', width: 2 },
    ]);
});

test('rect element strokes a closed box', () => {
    const element = { type: 'rect', x: 10, y: 20, w: 30, h: 40, color: '#000000', strokeWidth: 1 };
    assertDeepClose(PageElements.primitives(element, measure), [
        { kind: 'stroke', points: [[10, 20], [40, 20], [40, 60], [10, 60]], closed: true, cap: 'butt', color: '#000000', width: 1 },
    ]);
});

test('bounds of a text element fits its widest line', () => {
    const element = { type: 'text', x: 10, y: 20, text: 'Hello\nHi', fontSize: 10 };
    assertDeepClose(PageElements.bounds(element, measure), { x: 10, y: 20, w: 25, h: 24 });
});

test('bounds of an empty text element stays selectable', () => {
    const element = { type: 'text', x: 10, y: 20, text: '', fontSize: 10 };
    assertDeepClose(PageElements.bounds(element, measure), { x: 10, y: 20, w: 10, h: 12 });
});

test('bounds of a line drawn up and to the left is normalized', () => {
    const element = { type: 'line', x: 50, y: 40, w: -30, h: -10 };
    assert.deepEqual(PageElements.bounds(element, measure), { x: 20, y: 30, w: 30, h: 10 });
});

test('line element has a handle at each end', () => {
    const element = { type: 'line', x: 10, y: 20, w: 30, h: -5 };
    assert.deepEqual(PageElements.handles(element), [{ name: 'start', x: 10, y: 20 }, { name: 'end', x: 40, y: 15 }]);
});

test('text element has no resize handle', () => {
    assert.deepEqual(PageElements.handles({ type: 'text', x: 10, y: 20 }), []);
});

test('resizing a line moves only the dragged end', () => {
    const box = { x: 10, y: 10, w: 50, h: 0 };
    assert.deepEqual(PageElements.resize('line', box, 'start', 5, 5), { x: 15, y: 15, w: 45, h: -5 });
    assert.deepEqual(PageElements.resize('line', box, 'end', -80, 0), { x: 10, y: 10, w: -30, h: 0 });
});

test('resizing a line with snap keeps it horizontal or vertical', () => {
    assert.deepEqual(PageElements.resize('line', { x: 10, y: 10, w: 0, h: 0 }, 'end', 100, 7, true), { x: 10, y: 10, w: 100, h: 0 });
    assert.deepEqual(PageElements.resize('line', { x: 10, y: 10, w: 100, h: 0 }, 'start', -5, 30, true), { x: 5, y: 10, w: 105, h: 0 });
    assert.deepEqual(PageElements.resize('line', { x: 10, y: 10, w: 0, h: 0 }, 'end', 3, -60, true), { x: 10, y: 10, w: 0, h: -60 });
});

test('bounds of a box element is its own box', () => {
    const element = { type: 'signature', x: 5, y: 6, w: 70, h: 80 };
    assert.deepEqual(PageElements.bounds(element, measure), { x: 5, y: 6, w: 70, h: 80 });
});

test('box element has a single resize handle at its bottom-right corner', () => {
    const element = { type: 'signature', x: 5, y: 6, w: 70, h: 80 };
    assert.deepEqual(PageElements.handles(element), [{ name: 'end', x: 75, y: 86 }]);
});

test('resizing a box from its end handle never shrinks below the minimum size', () => {
    const box = { x: 10, y: 10, w: 50, h: 40 };
    assert.deepEqual(PageElements.resize('signature', box, 'end', 20, -35), { x: 10, y: 10, w: 70, h: PageElements.MIN_SIZE });
});

test('sanitizeText replaces characters the standard PDF font cannot encode', () => {
    const supported = new Set([...'Tanda tgn'].map(char => char.codePointAt(0)));
    assert.equal(PageElements.sanitizeText('Tanda\ttangan 😀\n', supported), 'Tanda?tangan ?\n');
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
