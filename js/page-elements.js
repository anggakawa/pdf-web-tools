// Geometri elemen yang ditambahkan ke halaman (teks, kotak, garis, coretan, kolom tanda tangan).
// Satuan point PDF pada halaman sebagaimana tampil: origin kiri atas, y ke bawah.
// Editor (SVG) dan export (pdf-lib) sama-sama menggambar dari primitives(), jadi hasilnya identik.

const LINE_HEIGHT = 1.2;

// Komposisi affine [a, b, c, d, e, f]: terapkan m2 dulu, lalu m1.
function multiply(m1, m2) {
    return [
        m1[0] * m2[0] + m1[2] * m2[1],
        m1[1] * m2[0] + m1[3] * m2[1],
        m1[0] * m2[2] + m1[2] * m2[3],
        m1[1] * m2[2] + m1[3] * m2[3],
        m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
        m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
    ];
}

function invert([a, b, c, d, e, f]) {
    const det = a * d - b * c;
    return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}

function stroke(points, element, { closed = false, cap = 'butt' } = {}) {
    return { kind: 'stroke', points, closed, cap, color: element.color, width: element.strokeWidth };
}

function textLines(element) {
    const { x, y, text, fontSize, color } = element;
    return text.split('\n')
        .map((line, i) => ({ kind: 'text', x, y: y + fontSize + i * fontSize * LINE_HEIGHT, text: line, size: fontSize, color }))
        .filter(primitive => primitive.text !== '');
}

const PageElements = {
    // Matriks dari ruang tampilan y-ke-atas (lebar x tinggi viewport) ke user space PDF.
    // viewTransform adalah viewport.transform pdf.js pada skala 1, sudah termasuk /Rotate dan offset CropBox.
    displayToUserMatrix(viewTransform, height) {
        return multiply(invert(viewTransform), [1, 0, 0, -1, 0, height]);
    },

    primitives(element) {
        switch (element.type) {
            case 'text':
                return textLines(element);
            case 'line':
                return [stroke([[element.x, element.y], [element.x + element.w, element.y + element.h]], element)];
            default:
                return [];
        }
    },

    svgPath({ points, closed }) {
        const path = points.length === 1 ? [points[0], points[0]] : points;
        return `M ${path.map(([x, y]) => `${x} ${y}`).join(' L ')}${closed ? ' Z' : ''}`;
    },

    hexToRgb(hex) {
        return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255);
    },
};

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PageElements;
}
