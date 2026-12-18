class UIComponents {
    constructor(fileHandler, pdfOperations) {
        this.fileHandler = fileHandler;
        this.pdfOperations = pdfOperations;
        this.pdfRenderer = new PDFRenderer();
        this.currentTool = 'home';
        this.draggedElement = null;
        this.currentPreviewPage = 1;
        this.totalPreviewPages = 1;

        this.organizeFile = null;
        this.organizePageOps = [];
        this.pdfToJpgFile = null;
        this.watermarkFile = null;
        this.pageNumbersFile = null;
        this.compressFile = null;
        this.editFile = null;
    }

    initialize() {
        this.setupNavigation();
        this.setupMergeTool();
        this.setupOrganizeTool();
        this.setupPdfToJpgTool();
        this.setupWatermarkTool();
        this.setupPageNumbersTool();
        this.setupCompressTool();
        this.setupEditTool();
        this.setupModal();
    }

    // Navigation

    setupNavigation() {
        document.getElementById('home-btn').addEventListener('click', () => {
            this.switchTool('home');
        });

        document.querySelectorAll('.tool-card').forEach(card => {
            card.addEventListener('click', () => {
                this.switchTool(card.dataset.tool);
            });
        });
    }

    switchTool(tool) {
        this.currentTool = tool;
        const sectionId = tool === 'home' ? 'home-section' : `${tool}-tool`;
        document.querySelectorAll('.tool-section').forEach(section => {
            section.classList.toggle('active', section.id === sectionId);
        });
    }

    // Shared helpers

    // Wire up a single-PDF upload area used by organize, pdf-to-jpg, watermark, page-numbers.
    setupSinglePdfUploader(toolKey, onFile) {
        const uploadArea = document.getElementById(`${toolKey}-upload-area`);
        const fileInput = document.getElementById(`${toolKey}-file-input`);
        const browseBtn = uploadArea.querySelector('.browse-btn');

        this.fileHandler.setupDragAndDrop(uploadArea, (files) => {
            if (files.length > 0) onFile(files[0]);
        });

        browseBtn.addEventListener('click', () => fileInput.click());
        this.fileHandler.handleFileSelection(fileInput, (files) => {
            if (files.length > 0) onFile(files[0]);
        });
    }

    // Run a tool operation with shared progress/notification handling.
    async runToolOperation(toolKey, config) {
        const btn = document.getElementById(config.buttonId);
        const progressContainer = document.getElementById(`${toolKey}-progress`);
        const progressBar = progressContainer.querySelector('.progress-fill');
        const progressText = progressContainer.querySelector('.progress-text');
        const originalHTML = btn.innerHTML;

        try {
            btn.disabled = true;
            btn.innerHTML = `<span class="spinner"></span> ${config.loadingText}`;
            progressContainer.style.display = 'block';
            progressBar.style.width = '0%';

            await config.run((progress, text) => {
                progressBar.style.width = `${progress * 100}%`;
                if (text) progressText.textContent = text;
            });

            this.showNotification('success', config.successTitle, config.successMessage);
        } catch (error) {
            this.showNotification('error', config.errorTitle, error.message);
        } finally {
            btn.disabled = false;
            btn.innerHTML = originalHTML;
            setTimeout(() => {
                progressContainer.style.display = 'none';
                progressBar.style.width = '0%';
            }, 2000);
        }
    }

    downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 100);
    }

    // Merge tool

    setupMergeTool() {
        const uploadArea = document.getElementById('merge-upload-area');
        const fileInput = document.getElementById('merge-file-input');
        const browseBtn = uploadArea.querySelector('.browse-btn');
        const mergeBtn = document.getElementById('merge-btn');
        const clearAllBtn = document.getElementById('merge-clear-all');

        this.fileHandler.setupDragAndDrop(uploadArea, (files) => {
            this.handleMergeFiles(files);
        });

        browseBtn.addEventListener('click', () => fileInput.click());
        this.fileHandler.handleFileSelection(fileInput, (files) => {
            this.handleMergeFiles(files);
        });

        mergeBtn.addEventListener('click', () => this.handleMergeOperation());
        clearAllBtn.addEventListener('click', () => this.clearMergeFiles());
    }

    async handleMergeFiles(files) {
        try {
            await this.fileHandler.addFilesToMerge(files);
            this.updateMergeFilesList();
            this.showNotification('success', 'Files Added', `${files.length} file(s) added successfully`);
        } catch (error) {
            this.showNotification('error', 'Error', error.message);
        }
    }

    updateMergeFilesList() {
        const filesList = document.getElementById('merge-files-list');
        const filesContainer = document.getElementById('merge-files-container');
        const mergeBtn = document.getElementById('merge-btn');

        if (this.fileHandler.mergeFiles.length === 0) {
            filesContainer.style.display = 'none';
            mergeBtn.disabled = true;
            return;
        }

        filesContainer.style.display = 'block';
        mergeBtn.disabled = false;

        filesList.innerHTML = '';
        this.fileHandler.mergeFiles.forEach((fileData) => {
            const fileItem = this.createFileItem(fileData);
            filesList.appendChild(fileItem);
        });

        this.setupDragAndDropForFiles();
    }

    createFileItem(fileData) {
        const div = document.createElement('div');
        div.className = 'file-item';
        div.dataset.fileId = fileData.id;
        div.draggable = true;

        div.innerHTML = `
            <div class="file-icon ${fileData.fileType}">
                <i class="fas ${fileData.icon}"></i>
            </div>
            <div class="file-info">
                <div class="file-name"></div>
                <div class="file-details"></div>
            </div>
            <div class="file-actions">
                <button class="file-action-btn preview" title="Preview" type="button">
                    <i class="fas fa-eye"></i>
                </button>
                <button class="file-action-btn delete" title="Remove" type="button">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        `;

        div.querySelector('.file-name').textContent = fileData.name;
        div.querySelector('.file-details').textContent =
            `${fileData.formattedSize} • ${fileData.fileType.toUpperCase()}`;

        const previewBtn = div.querySelector('.preview');
        const deleteBtn = div.querySelector('.delete');

        previewBtn.addEventListener('click', () => this.previewFile(fileData));
        deleteBtn.addEventListener('click', () => this.removeFile(fileData.id));

        return div;
    }

    setupDragAndDropForFiles() {
        const fileItems = document.querySelectorAll('#merge-files-list .file-item');
        fileItems.forEach(item => {
            item.addEventListener('dragstart', () => {
                this.draggedElement = item;
                item.classList.add('dragging');
            });

            item.addEventListener('dragover', (e) => {
                e.preventDefault();
                const afterElement = this.getDragAfterElement(e.currentTarget.parentNode, e.clientY);
                if (afterElement == null) {
                    e.currentTarget.parentNode.appendChild(this.draggedElement);
                } else {
                    e.currentTarget.parentNode.insertBefore(this.draggedElement, afterElement);
                }
            });

            item.addEventListener('drop', (e) => {
                e.preventDefault();
                this.updateFileOrder();
            });

            item.addEventListener('dragend', () => {
                item.classList.remove('dragging');
                this.draggedElement = null;
            });
        });
    }

    getDragAfterElement(container, y) {
        const draggableElements = [...container.querySelectorAll('.file-item:not(.dragging)')];

        return draggableElements.reduce((closest, child) => {
            const box = child.getBoundingClientRect();
            const offset = y - box.top - box.height / 2;

            if (offset < 0 && offset > closest.offset) {
                return { offset: offset, element: child };
            } else {
                return closest;
            }
        }, { offset: Number.NEGATIVE_INFINITY }).element;
    }

    updateFileOrder() {
        const fileItems = document.querySelectorAll('#merge-files-list .file-item');
        const newOrder = [];

        fileItems.forEach(item => {
            const fileId = item.dataset.fileId;
            const fileData = this.fileHandler.mergeFiles.find(f => f.id === fileId);
            if (fileData) {
                newOrder.push(fileData);
            }
        });

        this.fileHandler.mergeFiles = newOrder;
    }

    removeFile(fileId) {
        this.fileHandler.removeFileFromMerge(fileId);
        this.updateMergeFilesList();
        this.showNotification('info', 'File Removed', 'File removed from merge list');
    }

    clearMergeFiles() {
        this.fileHandler.clearMergeFiles();
        this.updateMergeFilesList();
        this.showNotification('info', 'Cleared', 'All files removed from merge list');
    }

    async handleMergeOperation() {
        if (!this.fileHandler.canMergeFiles()) {
            this.showNotification('error', 'No Files', 'Please add files to merge');
            return;
        }

        await this.runToolOperation('merge', {
            buttonId: 'merge-btn',
            loadingText: 'Merging...',
            successTitle: 'Merge Complete',
            successMessage: 'Files merged successfully',
            errorTitle: 'Merge Failed',
            run: async (onProgress) => {
                const files = this.fileHandler.getMergeFilesData();
                const bytes = await this.pdfOperations.mergeFiles(files, onProgress);
                const filename = this.pdfOperations.generateFilename('merged', 'files');
                this.pdfOperations.downloadPDFBytes(bytes, filename);
            },
        });
    }

    // Preview modal (used by merge tool file list)

    async previewFile(fileData) {
        const modal = document.getElementById('preview-modal');
        const canvas = document.getElementById('preview-canvas');
        const filename = document.getElementById('preview-filename');
        const filesize = document.getElementById('preview-size');
        const modalHeader = modal.querySelector('.modal-header h3');
        const modalBody = modal.querySelector('.modal-body');

        try {
            filename.textContent = fileData.name;
            filesize.textContent = fileData.formattedSize;

            if (fileData.fileType === 'image') {
                modalHeader.textContent = 'Image Preview';
                const dataUrl = await this.fileHandler.getImagePreview(fileData.file);
                const img = new Image();
                img.onload = () => {
                    canvas.width = img.width;
                    canvas.height = img.height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0);
                };
                img.src = dataUrl;
            } else if (fileData.fileType === 'pdf') {
                modalHeader.textContent = 'PDF Preview';

                await this.pdfRenderer.initialize();

                const pageCount = await this.pdfRenderer.getPageCount(fileData.file);
                this.currentPreviewPage = 1;
                this.totalPreviewPages = pageCount;

                this.addPageNavigation(modalBody, fileData, canvas);

                await this.renderPDFPage(fileData.file, 1, canvas);
            }

            modal.style.display = 'block';
        } catch (error) {
            this.showNotification('error', 'Preview Error', error.message);
        }
    }

    addPageNavigation(modalBody, fileData, canvas) {
        const existingNav = modalBody.querySelector('.page-navigation');
        if (existingNav) {
            existingNav.remove();
        }

        if (this.totalPreviewPages <= 1) return;

        const navigation = document.createElement('div');
        navigation.className = 'page-navigation';
        navigation.style.cssText = `
            display: flex;
            justify-content: center;
            align-items: center;
            gap: 1rem;
            margin-top: 1rem;
            padding-top: 1rem;
            border-top: 1px solid #e5e7eb;
        `;

        const prevBtn = document.createElement('button');
        prevBtn.innerHTML = '<i class="fas fa-chevron-left"></i> Previous';
        prevBtn.className = 'btn';
        prevBtn.type = 'button';
        prevBtn.style.cssText = `
            padding: 0.5rem 1rem;
            border: 1px solid #e5e7eb;
            background: white;
            border-radius: 0.375rem;
            cursor: pointer;
            font-size: 0.875rem;
        `;
        prevBtn.disabled = this.currentPreviewPage === 1;

        const pageInfo = document.createElement('span');
        pageInfo.textContent = `Page ${this.currentPreviewPage} of ${this.totalPreviewPages}`;
        pageInfo.style.cssText = `
            font-size: 0.875rem;
            color: #6b7280;
            font-weight: 500;
        `;

        const nextBtn = document.createElement('button');
        nextBtn.innerHTML = 'Next <i class="fas fa-chevron-right"></i>';
        nextBtn.className = 'btn';
        nextBtn.type = 'button';
        nextBtn.style.cssText = `
            padding: 0.5rem 1rem;
            border: 1px solid #e5e7eb;
            background: white;
            border-radius: 0.375rem;
            cursor: pointer;
            font-size: 0.875rem;
        `;
        nextBtn.disabled = this.currentPreviewPage === this.totalPreviewPages;

        prevBtn.addEventListener('click', async () => {
            if (this.currentPreviewPage > 1) {
                this.currentPreviewPage--;
                await this.updatePagePreview(fileData.file, canvas, prevBtn, nextBtn, pageInfo);
            }
        });

        nextBtn.addEventListener('click', async () => {
            if (this.currentPreviewPage < this.totalPreviewPages) {
                this.currentPreviewPage++;
                await this.updatePagePreview(fileData.file, canvas, prevBtn, nextBtn, pageInfo);
            }
        });

        navigation.appendChild(prevBtn);
        navigation.appendChild(pageInfo);
        navigation.appendChild(nextBtn);
        modalBody.appendChild(navigation);
    }

    async updatePagePreview(file, canvas, prevBtn, nextBtn, pageInfo) {
        try {
            await this.renderPDFPage(file, this.currentPreviewPage, canvas);

            prevBtn.disabled = this.currentPreviewPage === 1;
            nextBtn.disabled = this.currentPreviewPage === this.totalPreviewPages;
            pageInfo.textContent = `Page ${this.currentPreviewPage} of ${this.totalPreviewPages}`;
        } catch (error) {
            this.showNotification('error', 'Preview Error', error.message);
        }
    }

    async renderPDFPage(file, pageNumber, canvas) {
        try {
            await this.pdfRenderer.renderPageToCanvas(file, pageNumber, canvas, 1.5);
        } catch (error) {
            console.error('Error rendering PDF page:', error);

            canvas.width = 400;
            canvas.height = 300;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#f9fafb';
            ctx.fillRect(0, 0, 400, 300);
            ctx.fillStyle = '#6b7280';
            ctx.font = '16px system-ui';
            ctx.textAlign = 'center';
            ctx.fillText('Failed to load PDF preview', 200, 150);
        }
    }

    // Organize tool

    setupOrganizeTool() {
        this.setupSinglePdfUploader('organize', (file) => this.handleOrganizeFile(file));

        document.getElementById('organize-apply').addEventListener('click', () => {
            this.handleOrganizeApply();
        });
        document.getElementById('organize-reset').addEventListener('click', () => {
            this.resetOrganize();
        });
    }

    async handleOrganizeFile(file) {
        try {
            this.organizeFile = this.fileHandler.validatePdfFile(file);

            await this.pdfRenderer.initialize();
            const pageCount = await this.pdfRenderer.getPageCount(file);

            this.organizePageOps = [];
            for (let i = 0; i < pageCount; i++) {
                this.organizePageOps.push({
                    id: crypto.randomUUID(),
                    originalIndex: i,
                    rotation: 0,
                    deleted: false,
                });
            }

            document.getElementById('organize-filename').textContent = file.name;
            document.getElementById('organize-container').style.display = 'block';
            document.getElementById('organize-upload-area').style.display = 'none';

            await this.renderOrganizePages();
            this.updateOrganizeApplyButton();
            this.showNotification('success', 'File Loaded', `${file.name} loaded with ${pageCount} pages`);
        } catch (error) {
            this.showNotification('error', 'Error', error.message);
        }
    }

    async renderOrganizePages() {
        const container = document.getElementById('organize-pages');
        container.innerHTML = '';

        for (const op of this.organizePageOps) {
            const item = await this.createOrganizePageItem(op);
            container.appendChild(item);
        }

        this.setupOrganizeDragAndDrop();
    }

    async createOrganizePageItem(op) {
        const div = document.createElement('div');
        div.className = 'organize-page-item';
        if (op.deleted) div.classList.add('deleted');
        div.dataset.opId = op.id;
        div.draggable = !op.deleted;

        div.innerHTML = `
            <div class="page-thumbnail">
                <canvas></canvas>
            </div>
            <div class="organize-page-actions"></div>
            <div class="organize-page-label"></div>
        `;

        div.querySelector('.organize-page-label').textContent =
            op.deleted ? 'Removed' : `Page ${op.originalIndex + 1}`;

        const sourceCanvas = await this.pdfRenderer.renderPage(
            this.organizeFile.file,
            op.originalIndex + 1,
            0.4,
            op.rotation
        );
        const canvas = div.querySelector('canvas');
        canvas.width = sourceCanvas.width;
        canvas.height = sourceCanvas.height;
        canvas.getContext('2d').drawImage(sourceCanvas, 0, 0);

        const actions = div.querySelector('.organize-page-actions');
        if (op.deleted) {
            actions.appendChild(this.createPageActionBtn('restore', 'Restore page', 'fa-undo', (e) => {
                e.stopPropagation();
                this.restoreOrganizePage(op.id);
            }));
        } else {
            actions.appendChild(this.createPageActionBtn('rotate', 'Rotate 90°', 'fa-redo', (e) => {
                e.stopPropagation();
                this.rotateOrganizePage(op.id);
            }));
            actions.appendChild(this.createPageActionBtn('delete', 'Remove page', 'fa-trash', (e) => {
                e.stopPropagation();
                this.deleteOrganizePage(op.id);
            }));
        }

        return div;
    }

    createPageActionBtn(variant, title, iconClass, onClick) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `page-action-btn ${variant}`;
        btn.title = title;
        btn.innerHTML = `<i class="fas ${iconClass}"></i>`;
        btn.addEventListener('click', onClick);
        return btn;
    }

    setupOrganizeDragAndDrop() {
        const items = document.querySelectorAll('#organize-pages .organize-page-item');
        items.forEach(item => {
            item.addEventListener('dragstart', () => {
                this.draggedElement = item;
                item.classList.add('dragging');
            });

            item.addEventListener('dragover', (e) => {
                e.preventDefault();
                const container = document.getElementById('organize-pages');
                const afterElement = this.getDragAfterOrganizeElement(container, e.clientX, e.clientY);
                if (afterElement == null) {
                    container.appendChild(this.draggedElement);
                } else {
                    container.insertBefore(this.draggedElement, afterElement);
                }
            });

            item.addEventListener('drop', (e) => {
                e.preventDefault();
                this.updateOrganizePageOrder();
            });

            item.addEventListener('dragend', () => {
                item.classList.remove('dragging');
                this.draggedElement = null;
            });
        });
    }

    getDragAfterOrganizeElement(container, x, y) {
        const items = [...container.querySelectorAll('.organize-page-item:not(.dragging)')];
        if (items.length === 0) return null;

        let closest = null;
        let closestDist = Infinity;
        for (const item of items) {
            const box = item.getBoundingClientRect();
            const cx = box.left + box.width / 2;
            const cy = box.top + box.height / 2;
            const dist = Math.hypot(x - cx, y - cy);
            if (dist < closestDist) {
                closestDist = dist;
                closest = item;
            }
        }
        if (!closest) return null;

        const box = closest.getBoundingClientRect();
        const cx = box.left + box.width / 2;
        return x < cx ? closest : closest.nextElementSibling;
    }

    updateOrganizePageOrder() {
        const items = document.querySelectorAll('#organize-pages .organize-page-item');
        const newOrder = [];
        items.forEach(item => {
            const op = this.organizePageOps.find(o => o.id === item.dataset.opId);
            if (op) newOrder.push(op);
        });
        this.organizePageOps = newOrder;
    }

    async rotateOrganizePage(opId) {
        const op = this.organizePageOps.find(o => o.id === opId);
        if (!op) return;
        op.rotation = (op.rotation + 90) % 360;

        const item = document.querySelector(`#organize-pages [data-op-id="${opId}"]`);
        if (!item) return;
        const sourceCanvas = await this.pdfRenderer.renderPage(
            this.organizeFile.file,
            op.originalIndex + 1,
            0.4,
            op.rotation
        );
        const canvas = item.querySelector('canvas');
        canvas.width = sourceCanvas.width;
        canvas.height = sourceCanvas.height;
        canvas.getContext('2d').drawImage(sourceCanvas, 0, 0);
    }

    async deleteOrganizePage(opId) {
        const op = this.organizePageOps.find(o => o.id === opId);
        if (!op) return;
        op.deleted = true;
        await this.renderOrganizePages();
        this.updateOrganizeApplyButton();
    }

    async restoreOrganizePage(opId) {
        const op = this.organizePageOps.find(o => o.id === opId);
        if (!op) return;
        op.deleted = false;
        await this.renderOrganizePages();
        this.updateOrganizeApplyButton();
    }

    async resetOrganize() {
        if (!this.organizeFile) return;
        this.organizePageOps.forEach(op => {
            op.rotation = 0;
            op.deleted = false;
        });
        this.organizePageOps.sort((a, b) => a.originalIndex - b.originalIndex);
        await this.renderOrganizePages();
        this.updateOrganizeApplyButton();
        this.showNotification('info', 'Reset', 'All changes have been reset');
    }

    updateOrganizeApplyButton() {
        const btn = document.getElementById('organize-apply');
        const hasKept = this.organizePageOps.some(op => !op.deleted);
        btn.disabled = !hasKept;
    }

    async handleOrganizeApply() {
        if (!this.organizeFile) return;

        await this.runToolOperation('organize', {
            buttonId: 'organize-apply',
            loadingText: 'Processing...',
            successTitle: 'Done',
            successMessage: 'PDF organized successfully',
            errorTitle: 'Failed',
            run: async (onProgress) => {
                const bytes = await this.pdfOperations.applyPageOps(
                    this.organizeFile.file,
                    this.organizePageOps,
                    onProgress
                );
                const baseName = this.organizeFile.name.replace(/\.pdf$/i, '');
                const filename = this.pdfOperations.generateFilename(baseName, 'organized');
                this.pdfOperations.downloadPDFBytes(bytes, filename);
            },
        });
    }

    // PDF to JPG tool

    setupPdfToJpgTool() {
        this.setupSinglePdfUploader('pdf-to-jpg', (file) => this.handlePdfToJpgFile(file));

        document.getElementById('pdf-to-jpg-convert').addEventListener('click', () => {
            this.handlePdfToJpgConvert();
        });
        document.getElementById('pdf-to-jpg-reset').addEventListener('click', () => {
            this.resetPdfToJpg();
        });
    }

    resetPdfToJpg() {
        if (this.pdfToJpgFile) {
            this.pdfRenderer.clearCache(this.pdfToJpgFile.file);
        }
        this.pdfToJpgFile = null;
        document.getElementById('pdf-to-jpg-pages').innerHTML = '';
        document.getElementById('pdf-to-jpg-range').value = '';
        document.getElementById('pdf-to-jpg-container').style.display = 'none';
        document.getElementById('pdf-to-jpg-upload-area').style.display = 'block';
        document.getElementById('pdf-to-jpg-file-input').value = '';
    }

    async handlePdfToJpgFile(file) {
        try {
            this.pdfToJpgFile = this.fileHandler.validatePdfFile(file);

            await this.pdfRenderer.initialize();
            const pdfDoc = await this.pdfRenderer.loadPDF(file);
            const numPages = pdfDoc.numPages;

            document.getElementById('pdf-to-jpg-filename').textContent = file.name;
            document.getElementById('pdf-to-jpg-container').style.display = 'block';
            document.getElementById('pdf-to-jpg-upload-area').style.display = 'none';

            const container = document.getElementById('pdf-to-jpg-pages');
            container.innerHTML = '';
            for (let i = 1; i <= numPages; i++) {
                const item = document.createElement('div');
                item.className = 'page-item';
                item.innerHTML = `
                    <div class="page-thumbnail">
                        <canvas></canvas>
                    </div>
                    <div class="organize-page-label"></div>
                `;
                item.querySelector('.organize-page-label').textContent = `Page ${i}`;

                const sourceCanvas = await this.pdfRenderer.renderPage(file, i, 0.4);
                const canvas = item.querySelector('canvas');
                canvas.width = sourceCanvas.width;
                canvas.height = sourceCanvas.height;
                canvas.getContext('2d').drawImage(sourceCanvas, 0, 0);

                container.appendChild(item);
            }

            this.showNotification('success', 'File Loaded', `${numPages} page(s) ready to convert`);
        } catch (error) {
            this.showNotification('error', 'Error', error.message);
        }
    }

    async handlePdfToJpgConvert() {
        if (!this.pdfToJpgFile) {
            this.showNotification('error', 'No File', 'Please upload a PDF first');
            return;
        }

        await this.runToolOperation('pdf-to-jpg', {
            buttonId: 'pdf-to-jpg-convert',
            loadingText: 'Converting...',
            successTitle: 'Converted',
            successMessage: 'Your images are downloading',
            errorTitle: 'Conversion Failed',
            run: async (onProgress) => {
                const file = this.pdfToJpgFile.file;
                const baseName = this.pdfToJpgFile.name.replace(/\.pdf$/i, '');
                const qualityPreset = document.getElementById('pdf-to-jpg-quality').value;
                const rangeText = document.getElementById('pdf-to-jpg-range').value;
                const { scale, jpegQuality } = qualityPreset === 'high'
                    ? { scale: 3.0, jpegQuality: 0.92 }
                    : { scale: 2.0, jpegQuality: 0.92 };

                const pdfDoc = await this.pdfRenderer.loadPDF(file);
                const pages = this.pdfOperations.parsePageRange(rangeText, pdfDoc.numPages);
                const pad = String(pdfDoc.numPages).length;

                const renderJpeg = async (pageNumber) => {
                    const canvas = await this.pdfRenderer.renderPage(file, pageNumber, scale, 0, false);
                    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', jpegQuality));
                    if (!blob) throw new Error(`Could not encode page ${pageNumber} as JPEG`);
                    return blob;
                };

                if (pages.length === 1) {
                    onProgress(0.5, 'Rendering page...');
                    const blob = await renderJpeg(pages[0]);
                    onProgress(1, 'Downloading...');
                    const filename = pdfDoc.numPages === 1
                        ? `${baseName}.jpg`
                        : `${baseName}-page-${String(pages[0]).padStart(pad, '0')}.jpg`;
                    this.downloadBlob(blob, filename);
                    return;
                }

                if (typeof JSZip === 'undefined') {
                    throw new Error('ZIP library failed to load. Check your internet connection and reload.');
                }
                const zip = new JSZip();
                for (let i = 0; i < pages.length; i++) {
                    const pageNumber = pages[i];
                    onProgress(i / pages.length, `Rendering page ${pageNumber} (${i + 1}/${pages.length})...`);
                    const blob = await renderJpeg(pageNumber);
                    zip.file(`${baseName}-page-${String(pageNumber).padStart(pad, '0')}.jpg`, blob);
                }
                onProgress(0.95, 'Creating ZIP archive...');
                const zipBlob = await zip.generateAsync({ type: 'blob' });
                this.downloadBlob(zipBlob, `${baseName}-pages.zip`);
            },
        });
    }

    // Watermark tool

    setupWatermarkTool() {
        this.setupSinglePdfUploader('watermark', (file) => this.handleWatermarkFile(file));

        document.getElementById('watermark-apply').addEventListener('click', () => {
            this.handleWatermarkApply();
        });
    }

    handleWatermarkFile(file) {
        try {
            this.watermarkFile = this.fileHandler.validatePdfFile(file);

            document.getElementById('watermark-filename').textContent = file.name;
            document.getElementById('watermark-container').style.display = 'block';
            document.getElementById('watermark-upload-area').style.display = 'none';

            this.showNotification('success', 'File Loaded', `${file.name} ready for watermarking`);
        } catch (error) {
            this.showNotification('error', 'Error', error.message);
        }
    }

    async handleWatermarkApply() {
        if (!this.watermarkFile) {
            this.showNotification('error', 'No File', 'Please upload a PDF first');
            return;
        }

        const text = document.getElementById('watermark-text').value.trim();
        const position = document.getElementById('watermark-position').value;
        const opacity = parseFloat(document.getElementById('watermark-opacity').value);

        if (!text) {
            this.showNotification('error', 'Missing Text', 'Enter watermark text');
            return;
        }

        await this.runToolOperation('watermark', {
            buttonId: 'watermark-apply',
            loadingText: 'Applying...',
            successTitle: 'Watermark Applied',
            successMessage: 'PDF downloaded successfully',
            errorTitle: 'Failed',
            run: async (onProgress) => {
                const bytes = await this.pdfOperations.addTextWatermark(
                    this.watermarkFile.file,
                    { text, position, opacity },
                    onProgress
                );
                const baseName = this.watermarkFile.name.replace(/\.pdf$/i, '');
                const filename = this.pdfOperations.generateFilename(baseName, 'watermarked');
                this.pdfOperations.downloadPDFBytes(bytes, filename);
            },
        });
    }

    // Page numbers tool

    setupPageNumbersTool() {
        this.setupSinglePdfUploader('page-numbers', (file) => this.handlePageNumbersFile(file));

        document.getElementById('page-numbers-apply').addEventListener('click', () => {
            this.handlePageNumbersApply();
        });
    }

    handlePageNumbersFile(file) {
        try {
            this.pageNumbersFile = this.fileHandler.validatePdfFile(file);

            document.getElementById('page-numbers-filename').textContent = file.name;
            document.getElementById('page-numbers-container').style.display = 'block';
            document.getElementById('page-numbers-upload-area').style.display = 'none';

            this.showNotification('success', 'File Loaded', `${file.name} ready for numbering`);
        } catch (error) {
            this.showNotification('error', 'Error', error.message);
        }
    }

    async handlePageNumbersApply() {
        if (!this.pageNumbersFile) {
            this.showNotification('error', 'No File', 'Please upload a PDF first');
            return;
        }

        const position = document.getElementById('page-numbers-position').value;
        const format = document.getElementById('page-numbers-format').value;
        const startNumber = parseInt(document.getElementById('page-numbers-start').value, 10) || 1;

        await this.runToolOperation('page-numbers', {
            buttonId: 'page-numbers-apply',
            loadingText: 'Numbering...',
            successTitle: 'Page Numbers Added',
            successMessage: 'PDF downloaded successfully',
            errorTitle: 'Failed',
            run: async (onProgress) => {
                const bytes = await this.pdfOperations.addPageNumbers(
                    this.pageNumbersFile.file,
                    { position, format, startNumber },
                    onProgress
                );
                const baseName = this.pageNumbersFile.name.replace(/\.pdf$/i, '');
                const filename = this.pdfOperations.generateFilename(baseName, 'numbered');
                this.pdfOperations.downloadPDFBytes(bytes, filename);
            },
        });
    }

    // Compress tool

    setupCompressTool() {
        this.setupSinglePdfUploader('compress', (file) => this.handleCompressFile(file));

        document.getElementById('compress-apply').addEventListener('click', () => {
            this.handleCompressApply();
        });
    }

    handleCompressFile(file) {
        try {
            this.compressFile = this.fileHandler.validatePdfFile(file);

            document.getElementById('compress-filename').textContent = file.name;
            document.getElementById('compress-original-size').textContent =
                this.fileHandler.formatFileSize(file.size);
            document.getElementById('compress-container').style.display = 'block';
            document.getElementById('compress-upload-area').style.display = 'none';

            this.showNotification('success', 'File Loaded', `${file.name} ready for compression`);
        } catch (error) {
            this.showNotification('error', 'Error', error.message);
        }
    }

    async handleCompressApply() {
        if (!this.compressFile) {
            this.showNotification('error', 'No File', 'Please upload a PDF first');
            return;
        }

        const qualityPreset = document.getElementById('compress-quality').value;
        const presets = {
            low:    { scale: 2.0, jpegQuality: 0.85 },
            medium: { scale: 1.5, jpegQuality: 0.7 },
            high:   { scale: 1.0, jpegQuality: 0.5 },
        };
        const { scale, jpegQuality } = presets[qualityPreset];
        const originalSize = this.compressFile.size;

        const config = {
            buttonId: 'compress-apply',
            loadingText: 'Compressing...',
            successTitle: 'Compression Complete',
            successMessage: '',
            errorTitle: 'Compression Failed',
            run: async (onProgress) => {
                const file = this.compressFile.file;

                await this.pdfRenderer.initialize();
                const pdfDoc = await this.pdfRenderer.loadPDF(file);
                const numPages = pdfDoc.numPages;

                // Render each page to JPEG at the chosen quality
                const pageImages = [];
                for (let i = 1; i <= numPages; i++) {
                    onProgress((i - 1) / numPages * 0.8, `Rendering page ${i}/${numPages}...`);

                    // Get original page dimensions so the output PDF has correct print size
                    const origPage = await pdfDoc.getPage(i);
                    const origViewport = origPage.getViewport({ scale: 1.0 });

                    const canvas = await this.pdfRenderer.renderPage(file, i, scale, 0, false);
                    const blob = await new Promise((resolve) =>
                        canvas.toBlob(resolve, 'image/jpeg', jpegQuality)
                    );
                    if (!blob) throw new Error(`Could not encode page ${i} as JPEG`);
                    pageImages.push({
                        blob,
                        pageWidth: origViewport.width,
                        pageHeight: origViewport.height,
                    });
                }

                onProgress(0.85, 'Building compressed PDF...');

                // Assemble a new PDF from the JPEG images
                const newPdf = await PDFLib.PDFDocument.create();
                for (const { blob, pageWidth, pageHeight } of pageImages) {
                    const arrayBuffer = await blob.arrayBuffer();
                    const jpgImage = await newPdf.embedJpg(new Uint8Array(arrayBuffer));
                    const page = newPdf.addPage([pageWidth, pageHeight]);
                    page.drawImage(jpgImage, {
                        x: 0,
                        y: 0,
                        width: pageWidth,
                        height: pageHeight,
                    });
                }

                onProgress(0.95, 'Saving...');
                const compressedBytes = await newPdf.save();

                // Download the compressed file
                const baseName = this.compressFile.name.replace(/\.pdf$/i, '');
                const filename = this.pdfOperations.generateFilename(baseName, 'compressed');
                this.pdfOperations.downloadPDFBytes(compressedBytes, filename);

                // Build a size comparison message
                const compressedSize = compressedBytes.length;
                const fromSize = this.fileHandler.formatFileSize(originalSize);
                const toSize = this.fileHandler.formatFileSize(compressedSize);

                if (compressedSize < originalSize) {
                    const reduction = ((1 - compressedSize / originalSize) * 100).toFixed(1);
                    config.successMessage = `${fromSize} \u2192 ${toSize} (${reduction}% smaller)`;
                } else {
                    const increase = ((compressedSize / originalSize - 1) * 100).toFixed(1);
                    config.successMessage = `${fromSize} \u2192 ${toSize} (increased ${increase}% \u2014 PDF may already be optimized)`;
                }
            },
        };

        await this.runToolOperation('compress', config);
    }

    // Edit & sign tool

    setupEditTool() {
        this.pdfEditor = new PDFEditor(this.pdfRenderer);
        this.setupSinglePdfUploader('edit', (file) => this.handleEditFile(file));

        document.getElementById('edit-apply').addEventListener('click', () => {
            this.handleEditApply();
        });
    }

    async handleEditFile(file) {
        const container = document.getElementById('edit-container');
        const uploadArea = document.getElementById('edit-upload-area');

        try {
            this.editFile = this.fileHandler.validatePdfFile(file);

            // PDF yang tak bisa diubah (mis. terenkripsi) ditolak sekarang, bukan setelah semua elemen ditempatkan.
            const { valid, error } = await this.pdfOperations.validatePDF(file);
            if (!valid) {
                throw new Error(error);
            }

            // Editor harus sudah tampil agar halaman dirender selebar ruang yang tersedia.
            document.getElementById('edit-filename').textContent = file.name;
            container.style.display = 'block';
            uploadArea.style.display = 'none';

            await this.pdfEditor.load(file);
            this.showNotification('success', 'File Loaded', `${file.name} ready for editing`);
        } catch (error) {
            this.editFile = null;
            container.style.display = 'none';
            uploadArea.style.display = 'block';
            this.showNotification('error', 'Error', error.message);
        }
    }

    async handleEditApply() {
        if (!this.editFile) {
            this.showNotification('error', 'No File', 'Please upload a PDF first');
            return;
        }

        if (!this.pdfEditor.hasElements()) {
            this.showNotification('info', 'Nothing to Save', 'Add at least one element to a page first');
            return;
        }

        await this.runToolOperation('edit', {
            buttonId: 'edit-apply',
            loadingText: 'Saving...',
            successTitle: 'PDF Saved',
            successMessage: 'Edited PDF downloaded successfully',
            errorTitle: 'Save Failed',
            run: async (onProgress) => {
                const bytes = await this.pdfOperations.addPageElements(
                    this.editFile.file,
                    this.pdfEditor.getPageEdits(),
                    onProgress
                );
                const baseName = this.editFile.name.replace(/\.pdf$/i, '');
                const filename = this.pdfOperations.generateFilename(baseName, 'edited');
                this.pdfOperations.downloadPDFBytes(bytes, filename);
            },
        });
    }

    // Modal and notifications

    setupModal() {
        const modal = document.getElementById('preview-modal');
        const closeBtn = modal.querySelector('.close');

        closeBtn.addEventListener('click', () => {
            modal.style.display = 'none';
        });

        window.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.style.display = 'none';
            }
        });
    }

    showNotification(type, title, message) {
        const container = document.getElementById('notification-container');
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;

        const icons = {
            success: 'fa-check-circle',
            error: 'fa-exclamation-circle',
            info: 'fa-info-circle'
        };

        notification.innerHTML = `
            <i class="fas ${icons[type]}"></i>
            <div class="notification-content">
                <div class="notification-title"></div>
                <div class="notification-message"></div>
            </div>
        `;
        notification.querySelector('.notification-title').textContent = title;
        notification.querySelector('.notification-message').textContent = message;

        container.appendChild(notification);

        setTimeout(() => {
            notification.style.animation = 'notificationSlideIn 0.3s ease reverse';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, 5000);
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = UIComponents;
}
