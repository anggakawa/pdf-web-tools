// Editor interaktif untuk menempatkan elemen (kolom tanda tangan, teks, kotak, garis, coretan) di atas halaman PDF.
// Koordinat elemen dalam point halaman sebagaimana tampil; lihat PageElements.
class PDFEditor {
    static SVG_NS = 'http://www.w3.org/2000/svg';
    static MAX_RENDER_SCALE = 4;
    static HANDLE_RADIUS_PX = 6;
    static HIT_PADDING_PX = 4;
    static CLICK_TOLERANCE_PX = 4;
    static HISTORY_LIMIT = 100;

    static TOOL_HINTS = {
        select: 'Click an element to select it. Drag to move it; drag the round handle to resize it.',
        signature: 'Drag on the page to draw a signature block, or click to place one at the default size.',
        text: 'Click on the page to add text, then type it in this panel.',
        rect: 'Drag on the page to draw a box, or click to place one at the default size.',
        line: 'Drag on the page to draw a line; hold Shift to keep it straight. Click to place a default line.',
        pen: 'Draw on the page with the mouse, pen, or finger. All strokes until you switch tools form one drawing that you can move and resize with Select.',
    };

    static SELECTION_HINT = 'Change the color or stroke from the toolbar, drag the round handle to resize, or press Delete to remove it.';

    // Per jenis elemen: gaya toolbar yang berlaku, ukuran bila dibuat dengan sekali klik, dan properti awalnya.
    static ELEMENT_TYPES = {
        signature: {
            styles: ['color', 'strokeWidth', 'fontSize'],
            size: { w: 170, h: 110 },
            props: () => ({ border: true, columns: [{ title: 'Title', name: 'Name' }] }),
        },
        text: {
            styles: ['color', 'fontSize'],
            props: () => ({ text: 'Text' }),
        },
        rect: {
            styles: ['color', 'strokeWidth'],
            size: { w: 160, h: 60 },
            props: () => ({}),
        },
        line: {
            styles: ['color', 'strokeWidth'],
            size: { w: 160, h: 0 },
            props: () => ({}),
        },
        ink: {
            styles: ['color', 'strokeWidth'],
            props: () => ({ strokes: [] }),
        },
    };

    static #svgNode(tag, attributes) {
        const node = document.createElementNS(PDFEditor.SVG_NS, tag);
        for (const [name, value] of Object.entries(attributes)) {
            node.setAttribute(name, value);
        }
        return node;
    }

    static #panelHint(text) {
        const hint = document.createElement('p');
        hint.className = 'editor-hint';
        hint.textContent = text;
        return hint;
    }

    constructor(pdfRenderer) {
        this.pdfRenderer = pdfRenderer;
        this.stage = document.getElementById('edit-stage');
        this.overlay = document.getElementById('edit-overlay');
        this.panel = document.getElementById('edit-panel');
        this.pageInfo = document.getElementById('edit-page-info');
        this.prevButton = document.getElementById('edit-prev');
        this.nextButton = document.getElementById('edit-next');
        this.undoButton = document.getElementById('edit-undo');
        this.toolButtons = document.querySelectorAll('[data-edit-tool]');
        this.styleInputs = {
            color: document.getElementById('edit-color'),
            strokeWidth: document.getElementById('edit-stroke-width'),
            fontSize: document.getElementById('edit-font-size'),
        };

        this.file = null;
        this.pdfDoc = null;
        this.pageIndex = 0;
        this.views = [];
        this.elements = [];
        this.selectedId = null;
        this.tool = 'select';
        this.style = { color: '#000000', strokeWidth: 1, fontSize: 12 };
        this.drag = null;
        this.inkId = null;
        this.history = [];
        this.pendingEdit = null;
        this.pointsPerPixel = 1;
        this.measure = null;
        this.supportedCodePoints = null;

        this.setupToolbar();
        this.setupPointer();
    }

    async load(file) {
        await this.pdfRenderer.initialize();
        if (!this.measure) {
            await this.loadFontMetrics();
        }

        this.file = file;
        this.pdfDoc = await this.pdfRenderer.loadPDF(file);
        this.views = [];
        this.elements = [];
        this.history = [];
        this.undoButton.disabled = true;
        this.setTool('select');
        await this.showPage(0);
    }

    // Metrik Helvetica dari pdf-lib, font yang sama dengan saat export.
    async loadFontMetrics() {
        const doc = await PDFLib.PDFDocument.create();
        const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
        this.measure = (text, size) => font.widthOfTextAtSize(text, size);
        this.supportedCodePoints = new Set(font.getCharacterSet());
    }

    async showPage(index) {
        if (index < 0 || index >= this.pdfDoc.numPages) return;
        this.pageIndex = index;
        this.selectedId = null;
        this.inkId = null;

        const page = await this.pdfDoc.getPage(index + 1);
        const viewport = page.getViewport({ scale: 1 });
        const displayWidth = this.stage.clientWidth || viewport.width;
        const scale = Math.min(PDFEditor.MAX_RENDER_SCALE, (displayWidth * window.devicePixelRatio) / viewport.width);
        const canvas = document.createElement('canvas');
        await this.pdfRenderer.renderPageToCanvas(this.file, index + 1, canvas, scale);
        if (this.pageIndex !== index) return;

        this.views[index] = { width: viewport.width, height: viewport.height, transform: viewport.transform };
        this.stage.querySelector('canvas').replaceWith(canvas);
        this.overlay.setAttribute('viewBox', `0 0 ${viewport.width} ${viewport.height}`);
        this.pageInfo.textContent = `Page ${index + 1} of ${this.pdfDoc.numPages}`;
        this.prevButton.disabled = index === 0;
        this.nextButton.disabled = index === this.pdfDoc.numPages - 1;
        this.render();
    }

    // Elemen dikelompokkan per halaman beserta viewport-nya, siap untuk PDFOperations.addPageElements.
    getPageEdits() {
        const pageIndexes = [...new Set(this.elements.map(element => element.page))].sort((a, b) => a - b);
        return pageIndexes.map(pageIndex => ({
            pageIndex,
            view: this.views[pageIndex],
            elements: this.elements.filter(element => element.page === pageIndex),
        }));
    }

    hasElements() {
        return this.elements.length > 0;
    }

    // Toolbar

    setupToolbar() {
        this.toolButtons.forEach(button => {
            button.addEventListener('click', () => this.setTool(button.dataset.editTool));
        });

        for (const [key, input] of Object.entries(this.styleInputs)) {
            input.addEventListener('change', () => this.applyStyle(key, key === 'color' ? input.value : Number(input.value)));
        }

        document.getElementById('edit-delete').addEventListener('click', () => this.deleteSelected());
        this.undoButton.addEventListener('click', () => this.undo());
        this.prevButton.addEventListener('click', () => this.showPage(this.pageIndex - 1));
        this.nextButton.addEventListener('click', () => this.showPage(this.pageIndex + 1));
    }

    setTool(tool) {
        this.tool = tool;
        this.inkId = null;
        this.overlay.dataset.tool = tool;
        this.toolButtons.forEach(button => {
            const active = button.dataset.editTool === tool;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        });
        if (tool !== 'select') {
            this.selectedId = null;
        }
        this.render();
    }

    // Gaya berlaku untuk elemen baru, dan langsung untuk elemen terpilih yang punya properti itu.
    // Goresan pen setelah gaya berubah menjadi coretan baru, goresan sebelumnya tetap.
    applyStyle(key, value) {
        this.style[key] = value;
        this.inkId = null;
        const element = this.selectedElement();
        if (element && key in element) {
            this.change(() => {
                element[key] = value;
            });
            this.renderOverlay();
        }
    }

    syncStyleInputs(element) {
        for (const [key, input] of Object.entries(this.styleInputs)) {
            if (key in element) {
                input.value = element[key];
                this.style[key] = element[key];
            }
        }
    }

    // Selection and editing

    findElement(id) {
        return this.elements.find(element => element.id === id);
    }

    selectedElement() {
        return this.findElement(this.selectedId);
    }

    select(id) {
        this.selectedId = id;
        const element = this.selectedElement();
        if (element) {
            this.syncStyleInputs(element);
        }
        this.render();
    }

    deleteSelected() {
        if (!this.selectedId) return;
        this.change(() => {
            this.elements = this.elements.filter(element => element.id !== this.selectedId);
        });
        this.select(null);
    }

    // Escape: kembali ke tool Select, lalu lepas seleksi. true bila ada yang dibatalkan.
    cancel() {
        if (this.tool !== 'select') {
            this.setTool('select');
            return true;
        }
        if (this.selectedId) {
            this.select(null);
            return true;
        }
        return false;
    }

    createElement(type, point) {
        const { styles, props } = PDFEditor.ELEMENT_TYPES[type];
        const element = {
            id: crypto.randomUUID(),
            page: this.pageIndex,
            type,
            x: point.x,
            y: point.y,
            w: 0,
            h: 0,
            ...Object.fromEntries(styles.map(key => [key, this.style[key]])),
            ...props(),
        };
        this.elements.push(element);
        return element;
    }

    // Karakter yang tak bisa di-encode font PDF diganti, dan penggantinya ditampilkan di input.
    cleanText(input) {
        const text = PageElements.sanitizeText(input.value, this.supportedCodePoints);
        if (text !== input.value) {
            input.value = text;
        }
        return text;
    }

    // Undo

    snapshot() {
        return JSON.stringify(this.elements);
    }

    // Catat keadaan sebelum perubahan sebagai satu langkah undo, hanya bila memang ada yang berubah.
    remember(before) {
        if (before === this.snapshot()) return;
        this.history.push(before);
        if (this.history.length > PDFEditor.HISTORY_LIMIT) {
            this.history.shift();
        }
        this.undoButton.disabled = false;
    }

    change(mutate) {
        this.commitPendingEdit();
        const before = this.snapshot();
        mutate();
        this.remember(before);
    }

    // Suntingan teks di panel dicatat saat input selesai, sebelum perubahan lain, atau saat panel diganti.
    commitPendingEdit() {
        if (this.pendingEdit === null) return;
        this.remember(this.pendingEdit);
        this.pendingEdit = null;
    }

    undo() {
        if (this.drag) return;
        this.commitPendingEdit();
        const previous = this.history.pop();
        if (!previous) return;
        // inkId tetap: goresan berikutnya menyambung coretan yang dipulihkan, atau membuat baru bila coretan ikut hilang.
        this.elements = JSON.parse(previous);
        this.selectedId = null;
        this.undoButton.disabled = this.history.length === 0;
        this.render();
    }

    // Pointer interaction

    setupPointer() {
        this.overlay.addEventListener('pointerdown', (event) => this.onPointerDown(event));
        this.overlay.addEventListener('pointermove', (event) => this.onPointerMove(event));
        this.overlay.addEventListener('pointerup', () => this.onPointerUp());
        this.overlay.addEventListener('pointercancel', () => this.onPointerUp());
    }

    toPagePoint(event) {
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(this.overlay.getScreenCTM().inverse());
        return { x: point.x, y: point.y };
    }

    onPointerDown(event) {
        if (!event.isPrimary || !this.views[this.pageIndex]) return;
        this.commitPendingEdit();
        const point = this.toPagePoint(event);
        const handle = event.target.dataset.handle;
        const before = this.snapshot();

        if (handle) {
            this.startDrag('resize', this.selectedElement(), point, handle);
        } else if (this.tool === 'select') {
            const id = event.target.closest('[data-id]')?.dataset.id ?? null;
            this.select(id);
            if (!id) return;
            this.startDrag('move', this.selectedElement(), point);
        } else if (this.tool === 'pen') {
            this.startStroke(point);
        } else if (this.tool === 'text') {
            // Teks bisa langsung diseret ke posisinya sebelum tombol dilepas.
            this.startDrag('place', this.createElement('text', point), point);
        } else {
            this.startDrag('create', this.createElement(this.tool, point), point, 'end');
        }

        this.drag.before = before;
        this.overlay.setPointerCapture(event.pointerId);
        event.preventDefault();
    }

    startDrag(mode, element, origin, handle = null) {
        const { x, y, w, h } = element;
        this.drag = { mode, id: element.id, origin, handle, start: { x, y, w, h }, distance: 0 };
    }

    // Semua goresan sampai tool diganti menjadi satu coretan, misalnya satu tanda tangan utuh.
    startStroke(point) {
        const element = this.findElement(this.inkId) ?? this.createElement('ink', point);
        this.inkId = element.id;
        this.drag = { mode: 'draw', id: element.id, strokes: PageElements.inkPoints(element), points: [[point.x, point.y]] };
        this.updateInk(element);
    }

    continueStroke(event) {
        const points = this.drag.points;
        for (const coalesced of event.getCoalescedEvents?.() ?? [event]) {
            const { x, y } = this.toPagePoint(coalesced);
            const [lastX, lastY] = points[points.length - 1];
            if (Math.hypot(x - lastX, y - lastY) >= this.pointsPerPixel) {
                points.push([x, y]);
            }
        }
        this.updateInk(this.findElement(this.drag.id));
    }

    updateInk(element) {
        Object.assign(element, PageElements.inkFromStrokes([...this.drag.strokes, this.drag.points]));
        this.renderOverlay();
    }

    onPointerMove(event) {
        if (!this.drag) return;
        if (this.drag.mode === 'draw') {
            this.continueStroke(event);
            return;
        }

        const point = this.toPagePoint(event);
        const dx = point.x - this.drag.origin.x;
        const dy = point.y - this.drag.origin.y;
        const element = this.findElement(this.drag.id);

        if (this.drag.mode === 'move' || this.drag.mode === 'place') {
            const view = this.views[this.pageIndex];
            const box = PageElements.bounds({ ...element, ...this.drag.start }, this.measure);
            const offset = PageElements.clampOffset(box, dx, dy, view.width, view.height);
            element.x = this.drag.start.x + offset.dx;
            element.y = this.drag.start.y + offset.dy;
        } else {
            Object.assign(element, PageElements.resize(element.type, this.drag.start, this.drag.handle, dx, dy, event.shiftKey));
        }
        this.drag.distance = Math.max(this.drag.distance, Math.hypot(dx, dy));
        this.renderOverlay();
    }

    onPointerUp() {
        if (!this.drag) return;
        const { mode, id, distance, before } = this.drag;
        this.drag = null;

        // Klik tanpa seret: pakai ukuran bawaan, digeser masuk bila melewati tepi halaman.
        if (mode === 'create' && distance < PDFEditor.CLICK_TOLERANCE_PX * this.pointsPerPixel) {
            const element = this.findElement(id);
            const view = this.views[this.pageIndex];
            Object.assign(element, PDFEditor.ELEMENT_TYPES[element.type].size);
            const offset = PageElements.clampOffset(PageElements.bounds(element, this.measure), 0, 0, view.width, view.height);
            element.x += offset.dx;
            element.y += offset.dy;
        }
        this.remember(before);
        if (mode !== 'create' && mode !== 'place') return;

        this.setTool('select');
        this.select(id);
        if (mode === 'place') {
            // Fokus dipasang setelah pointer dilepas agar tidak diambil kembali oleh klik pada halaman.
            const input = this.panel.querySelector('[data-field="text"]');
            input.focus();
            input.select();
        }
    }

    // Rendering

    render() {
        if (!this.views[this.pageIndex]) return;
        this.renderOverlay();
        this.renderPanel();
    }

    renderOverlay() {
        const view = this.views[this.pageIndex];
        this.pointsPerPixel = view.width / (this.overlay.getBoundingClientRect().width || view.width);

        const nodes = this.elements
            .filter(element => element.page === this.pageIndex)
            .map(element => this.renderElement(element));
        const selected = this.selectedElement();
        if (selected) {
            nodes.push(this.renderSelection(selected));
        }
        this.overlay.replaceChildren(...nodes);
    }

    renderElement(element) {
        const group = PDFEditor.#svgNode('g', { 'data-id': element.id });
        const box = PageElements.bounds(element, this.measure);
        const padding = PDFEditor.HIT_PADDING_PX * this.pointsPerPixel;
        group.append(PDFEditor.#svgNode('rect', {
            class: 'edit-hit',
            x: box.x - padding,
            y: box.y - padding,
            width: box.w + padding * 2,
            height: box.h + padding * 2,
        }));

        for (const primitive of PageElements.primitives(element, this.measure)) {
            group.append(primitive.kind === 'text' ? this.renderText(primitive) : this.renderStroke(primitive));
        }
        return group;
    }

    renderText(primitive) {
        const node = PDFEditor.#svgNode('text', { x: primitive.x, y: primitive.y, 'font-size': primitive.size, fill: primitive.color });
        node.textContent = primitive.text;
        return node;
    }

    renderStroke(primitive) {
        return PDFEditor.#svgNode('path', {
            d: PageElements.svgPath(primitive),
            fill: 'none',
            stroke: primitive.color,
            'stroke-width': primitive.width,
            'stroke-linecap': primitive.cap,
        });
    }

    renderSelection(element) {
        const group = PDFEditor.#svgNode('g', {});
        const box = PageElements.bounds(element, this.measure);
        const padding = PDFEditor.HIT_PADDING_PX * this.pointsPerPixel;
        group.append(PDFEditor.#svgNode('rect', {
            class: 'edit-selection',
            x: box.x - padding,
            y: box.y - padding,
            width: box.w + padding * 2,
            height: box.h + padding * 2,
        }));

        for (const handle of PageElements.handles(element)) {
            group.append(PDFEditor.#svgNode('circle', {
                class: 'edit-handle',
                'data-handle': handle.name,
                cx: handle.x,
                cy: handle.y,
                r: PDFEditor.HANDLE_RADIUS_PX * this.pointsPerPixel,
            }));
        }
        return group;
    }

    // Properties panel

    renderPanel() {
        this.commitPendingEdit();
        const element = this.selectedElement();
        if (!element) {
            this.panel.replaceChildren(PDFEditor.#panelHint(PDFEditor.TOOL_HINTS[this.tool]));
            return;
        }
        if (element.type === 'signature') {
            this.renderSignaturePanel(element);
            return;
        }
        if (element.type === 'text') {
            this.renderTextPanel(element);
            return;
        }
        this.panel.replaceChildren(PDFEditor.#panelHint(PDFEditor.SELECTION_HINT));
    }

    // Isi textarea dari target[field]; tiap ketikan langsung tampil, dan satu sesi suntingan menjadi satu langkah undo.
    bindText(textarea, target, field) {
        textarea.value = target[field];
        textarea.addEventListener('input', () => {
            if (this.pendingEdit === null) {
                this.pendingEdit = this.snapshot();
            }
            target[field] = this.cleanText(textarea);
            this.renderOverlay();
        });
        textarea.addEventListener('change', () => this.commitPendingEdit());
    }

    renderTextPanel(element) {
        this.panel.innerHTML = `
            <h4>Text</h4>
            <label>Content <textarea rows="4" data-field="text"></textarea></label>
        `;
        this.bindText(this.panel.querySelector('[data-field="text"]'), element, 'text');
        this.panel.append(PDFEditor.#panelHint('Set the font size and color from the toolbar.'));
    }

    renderSignaturePanel(element) {
        this.panel.innerHTML = `
            <h4>Signature block</h4>
            <label class="editor-check"><input type="checkbox" data-field="border"> Border</label>
            <div class="editor-columns"></div>
            <button class="btn-tool-secondary" data-action="add-column" type="button">
                <i class="fas fa-plus"></i>
                Add column
            </button>
        `;

        const border = this.panel.querySelector('[data-field="border"]');
        border.checked = element.border;
        border.addEventListener('change', () => {
            this.change(() => {
                element.border = border.checked;
            });
            this.renderOverlay();
        });

        const list = this.panel.querySelector('.editor-columns');
        element.columns.forEach((column, index) => list.append(this.renderColumnFields(element, column, index)));

        this.panel.querySelector('[data-action="add-column"]').addEventListener('click', () => {
            this.setColumns(element, [...element.columns, { title: 'Title', name: 'Name' }]);
        });
    }

    renderColumnFields(element, column, index) {
        const fieldset = document.createElement('fieldset');
        fieldset.className = 'editor-column';
        fieldset.innerHTML = `
            <legend></legend>
            <label>Title <textarea rows="2" data-field="title"></textarea></label>
            <label>Name <textarea rows="2" data-field="name"></textarea></label>
            <button class="editor-remove-column" type="button" title="Remove column">
                <i class="fas fa-times"></i>
            </button>
        `;
        fieldset.querySelector('legend').textContent = `Column ${index + 1}`;

        for (const field of ['title', 'name']) {
            this.bindText(fieldset.querySelector(`[data-field="${field}"]`), column, field);
        }

        const removeButton = fieldset.querySelector('.editor-remove-column');
        removeButton.disabled = element.columns.length === 1;
        removeButton.addEventListener('click', () => {
            this.setColumns(element, element.columns.filter((_, i) => i !== index));
        });
        return fieldset;
    }

    setColumns(element, columns) {
        this.change(() => {
            Object.assign(element, PageElements.fitColumns(element, columns.length, this.views[element.page].width));
            element.columns = columns;
        });
        this.render();
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PDFEditor;
}
