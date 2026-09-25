const assert = require('node:assert/strict');

const TOLERANCE = 1e-9;

// deepEqual yang toleran terhadap galat floating point pada angka.
function assertDeepClose(actual, expected, path = 'value') {
    if (typeof expected === 'number') {
        assert.ok(Math.abs(actual - expected) < TOLERANCE, `${path}: ${actual} != ${expected}`);
        return;
    }
    if (expected && typeof expected === 'object') {
        assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), `${path} keys`);
        for (const key of Object.keys(expected)) {
            assertDeepClose(actual[key], expected[key], `${path}.${key}`);
        }
        return;
    }
    assert.equal(actual, expected, path);
}

// Lebar teks palsu yang deterministik: setiap karakter selebar setengah ukuran font.
const measure = (text, size) => text.length * size * 0.5;

module.exports = { assertDeepClose, measure };
