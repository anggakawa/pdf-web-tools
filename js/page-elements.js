// Geometri elemen yang ditambahkan ke halaman (teks, kotak, garis, coretan, kolom tanda tangan).
// Satuan point PDF pada halaman sebagaimana tampil: origin kiri atas, y ke bawah.
// Editor (SVG) dan export (pdf-lib) sama-sama menggambar dari primitives(), jadi hasilnya identik.
class PageElements {
    static LINE_HEIGHT = 1.2;
    static MIN_SIZE = 10;
    static SIGNATURE_LINE_RATIO = 0.7;

    // Matriks dari ruang tampilan y-ke-atas (lebar x tinggi viewport) ke user space PDF.
    // viewTransform adalah viewport.transform pdf.js pada skala 1, sudah termasuk /Rotate dan offset CropBox.
    static displayToUserMatrix(viewTransform, height) {
        return PageElements.#multiply(PageElements.#invert(viewTransform), [1, 0, 0, -1, 0, height]);
    }

    // measure(text, size) memberi lebar teks dalam point untuk font Helvetica.
    static primitives(element, measure) {
        switch (element.type) {
            case 'text':
                return PageElements.#textBlock(element.text.split('\n'), element.y, element.fontSize, element.color, () => element.x);
            case 'line':
                return [PageElements.#stroke([[element.x, element.y], [element.x + element.w, element.y + element.h]], element)];
            case 'rect':
                return [PageElements.#stroke(PageElements.#corners(element), element, { closed: true })];
            case 'signature':
                return PageElements.#signaturePrimitives(element, measure);
            case 'ink':
                return PageElements.inkPoints(element).map(points => PageElements.#stroke(points, element, { cap: 'round' }));
            default:
                return [];
        }
    }

    // Posisi dan lebar kolom tanda tangan setelah jumlah kolom berubah: lebar per kolom tetap, tidak keluar halaman.
    static fitColumns(element, columnCount, pageWidth) {
        const w = Math.min((element.w / element.columns.length) * columnCount, pageWidth);
        return { x: Math.max(0, Math.min(element.x, pageWidth - w)), w };
    }

    // Coretan disimpan sebagai kotak pembatas dengan titik 0..1 di dalamnya,
    // jadi bisa digeser dan diubah ukurannya seperti elemen kotak lain.
    static inkFromStrokes(strokes) {
        const points = strokes.flat();
        const xs = points.map(([x]) => x);
        const ys = points.map(([, y]) => y);
        const x = Math.min(...xs);
        const y = Math.min(...ys);
        const w = Math.max(...xs) - x;
        const h = Math.max(...ys) - y;
        return {
            x,
            y,
            w,
            h,
            strokes: strokes.map(stroke => stroke.map(([px, py]) => [(px - x) / (w || 1), (py - y) / (h || 1)])),
        };
    }

    static inkPoints({ x, y, w, h, strokes }) {
        return strokes.map(stroke => stroke.map(([nx, ny]) => [x + nx * w, y + ny * h]));
    }

    // Geseran (dx, dy) yang dibatasi agar kotak tetap berada di dalam halaman.
    static clampOffset(box, dx, dy, pageWidth, pageHeight) {
        const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
        return {
            dx: clamp(dx, -box.x, pageWidth - box.x - box.w),
            dy: clamp(dy, -box.y, pageHeight - box.y - box.h),
        };
    }

    // Kotak yang ditempati elemen, untuk area klik, garis seleksi, dan batas halaman.
    static bounds(element, measure) {
        const { x, y, w, h } = element;
        switch (element.type) {
            case 'text': {
                const lines = element.text.split('\n');
                const widest = Math.max(element.fontSize, ...lines.map(line => measure(line, element.fontSize)));
                return { x, y, w: widest, h: lines.length * element.fontSize * PageElements.LINE_HEIGHT };
            }
            case 'line':
                return { x: Math.min(x, x + w), y: Math.min(y, y + h), w: Math.abs(w), h: Math.abs(h) };
            default:
                return { x, y, w, h };
        }
    }

    static handles(element) {
        const end = { name: 'end', x: element.x + element.w, y: element.y + element.h };
        switch (element.type) {
            case 'text':
                return [];
            case 'line':
                return [{ name: 'start', x: element.x, y: element.y }, end];
            default:
                return [end];
        }
    }

    // Ukuran baru dari kotak saat drag dimulai (box) bila handle digeser sejauh dx, dy.
    // snap menjaga garis tetap horizontal atau vertikal.
    static resize(type, box, handle, dx, dy, snap = false) {
        if (type === 'line') {
            return PageElements.#moveLineEnd(box, handle, dx, dy, snap);
        }
        const { MIN_SIZE } = PageElements;
        return { x: box.x, y: box.y, w: Math.max(MIN_SIZE, box.w + dx), h: Math.max(MIN_SIZE, box.h + dy) };
    }

    // Font standar PDF hanya mengenal WinAnsi; karakter lain membuat export gagal.
    static sanitizeText(text, supportedCodePoints) {
        return [...text].map(char => (char === '\n' || supportedCodePoints.has(char.codePointAt(0)) ? char : '?')).join('');
    }

    static svgPath({ points, closed }) {
        const path = points.length === 1 ? [points[0], points[0]] : points;
        return `M ${path.map(([x, y]) => `${x} ${y}`).join(' L ')}${closed ? ' Z' : ''}`;
    }

    static hexToRgb(hex) {
        return [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255);
    }

    // Komposisi affine [a, b, c, d, e, f]: terapkan m2 dulu, lalu m1.
    static #multiply(m1, m2) {
        return [
            m1[0] * m2[0] + m1[2] * m2[1],
            m1[1] * m2[0] + m1[3] * m2[1],
            m1[0] * m2[2] + m1[2] * m2[3],
            m1[1] * m2[2] + m1[3] * m2[3],
            m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
            m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
        ];
    }

    static #invert([a, b, c, d, e, f]) {
        const det = a * d - b * c;
        return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
    }

    // Geser satu ujung garis; dengan snap, ujung itu disejajarkan dengan ujung yang diam.
    static #moveLineEnd(box, handle, dx, dy, snap) {
        const start = [box.x, box.y];
        const end = [box.x + box.w, box.y + box.h];
        const [moving, fixed] = handle === 'start' ? [start, end] : [end, start];
        moving[0] += dx;
        moving[1] += dy;
        if (snap) {
            const axis = Math.abs(moving[0] - fixed[0]) >= Math.abs(moving[1] - fixed[1]) ? 1 : 0;
            moving[axis] = fixed[axis];
        }
        return { x: start[0], y: start[1], w: end[0] - start[0], h: end[1] - start[1] };
    }

    static #corners({ x, y, w, h }) {
        return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    }

    static #stroke(points, element, { closed = false, cap = 'butt' } = {}) {
        return { kind: 'stroke', points, closed, cap, color: element.color, width: element.strokeWidth };
    }

    // Baseline tiap baris berada satu ukuran font di bawah puncak barisnya.
    static #textBlock(lines, top, fontSize, color, xOfLine) {
        return lines
            .map((line, i) => ({
                kind: 'text',
                x: xOfLine(line),
                y: top + fontSize + i * fontSize * PageElements.LINE_HEIGHT,
                text: line,
                size: fontSize,
                color,
            }))
            .filter(primitive => primitive.text !== '');
    }

    // Per kolom: judul di atas, ruang tanda tangan, garis, lalu nama di bawah garis.
    static #signaturePrimitives(element, measure) {
        const { x, y, w, h, columns, fontSize, color } = element;
        const padding = fontSize * 0.5;
        const lineHeight = fontSize * PageElements.LINE_HEIGHT;
        const columnWidth = w / columns.length;

        const frame = element.border
            ? [
                PageElements.#stroke(PageElements.#corners(element), element, { closed: true }),
                ...columns.slice(1).map((_, i) => {
                    const separatorX = x + (i + 1) * columnWidth;
                    return PageElements.#stroke([[separatorX, y], [separatorX, y + h]], element);
                }),
            ]
            : [];

        const content = columns.flatMap((column, i) => {
            const centerX = x + (i + 0.5) * columnWidth;
            const centered = line => centerX - measure(line, fontSize) / 2;
            const halfLineWidth = (columnWidth * PageElements.SIGNATURE_LINE_RATIO) / 2;
            const nameLines = column.name.split('\n');
            const nameTop = y + h - padding - nameLines.length * lineHeight;
            return [
                ...PageElements.#textBlock(column.title.split('\n'), y + padding, fontSize, color, centered),
                PageElements.#stroke([[centerX - halfLineWidth, nameTop], [centerX + halfLineWidth, nameTop]], element),
                ...PageElements.#textBlock(nameLines, nameTop, fontSize, color, centered),
            ];
        });

        return [...frame, ...content];
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PageElements;
}
