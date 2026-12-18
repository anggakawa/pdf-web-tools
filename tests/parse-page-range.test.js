const test = require('node:test');
const assert = require('node:assert/strict');
const PDFOperations = require('../js/pdf-operations.js');

const ops = new PDFOperations();

test('parsePageRange: empty or "all" returns every page', () => {
    assert.deepEqual(ops.parsePageRange('', 3), [1, 2, 3]);
    assert.deepEqual(ops.parsePageRange('  ', 3), [1, 2, 3]);
    assert.deepEqual(ops.parsePageRange('ALL', 2), [1, 2]);
});

test('parsePageRange: single pages, ranges, duplicates and order', () => {
    assert.deepEqual(ops.parsePageRange('5, 1-3, 2, 3 - 4', 5), [1, 2, 3, 4, 5]);
    assert.deepEqual(ops.parsePageRange('4,2', 5), [2, 4]);
    assert.deepEqual(ops.parsePageRange('2-2', 5), [2]);
});

test('parsePageRange: rejects malformed and out-of-bounds input', () => {
    assert.throws(() => ops.parsePageRange('abc', 5), /Invalid page range/);
    assert.throws(() => ops.parsePageRange('1,,2', 5), /Invalid page range/);
    assert.throws(() => ops.parsePageRange('0', 5), /outside 1-5/);
    assert.throws(() => ops.parsePageRange('3-2', 5), /outside 1-5/);
    assert.throws(() => ops.parsePageRange('6', 5), /outside 1-5/);
    assert.throws(() => ops.parsePageRange('1-6', 5), /outside 1-5/);
});
