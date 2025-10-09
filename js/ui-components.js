class UIComponents {
    constructor(fileHandler, pdfOperations) {
        this.fileHandler = fileHandler;
        this.pdfOperations = pdfOperations;
        this.pdfRenderer = new PDFRenderer();
        this.currentTool = 'merge';
        this.selectedPages = new Set();
        this.draggedElement = null;
        this.currentPreviewPage = 1;
        this.totalPreviewPages = 1;
    }

    // Initialize UI components
    initialize() {
        this.setupNavigation();
        this.setupMergeTool();
        this.setupSplitTool();
        this.setupModal();
        this.setupNotifications();
    }

    // Setup navigation between tools
    setupNavigation() {
        const navButtons = document.querySelectorAll('.nav-btn');
        const toolSections = document.querySelectorAll('.tool-section');

        navButtons.forEach(button => {
            button.addEventListener('click', () => {
                const tool = button.dataset.tool;
                this.switchTool(tool);
            });
        });
    }

    // Switch between merge and split tools
    switchTool(tool) {
        // Update navigation buttons
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tool === tool);
        });

        // Update tool sections
        document.querySelectorAll('.tool-section').forEach(section => {
            section.classList.toggle('active', section.id === `${tool}-tool`);
        });

        this.currentTool = tool;
    }

    // Setup merge tool functionality
    setupMergeTool() {
        const uploadArea = document.getElementById('merge-upload-area');
        const fileInput = document.getElementById('merge-file-input');
        const browseBtn = uploadArea.querySelector('.browse-btn');
        const mergeBtn = document.getElementById('merge-btn');
        const clearAllBtn = document.getElementById('merge-clear-all');

        // Setup drag and drop
        this.fileHandler.setupDragAndDrop(uploadArea, (files) => {
            this.handleMergeFiles(files);
        });

        // Setup file selection
        browseBtn.addEventListener('click', () => fileInput.click());
        this.fileHandler.handleFileSelection(fileInput, (files) => {
            this.handleMergeFiles(files);
        });

        // Setup merge button
        mergeBtn.addEventListener('click', () => this.handleMergeOperation());

        // Setup clear all button
        clearAllBtn.addEventListener('click', () => this.clearMergeFiles());
    }

    // Setup split tool functionality
    setupSplitTool() {
        const uploadArea = document.getElementById('split-upload-area');
        const fileInput = document.getElementById('split-file-input');
        const browseBtn = uploadArea.querySelector('.browse-btn');
        const splitBtn = document.getElementById('split-btn');
        const selectAllBtn = document.getElementById('select-all-pages');
        const deselectAllBtn = document.getElementById('deselect-all-pages');
        const addPagesBtn = document.getElementById('add-new-pages');

        // Setup drag and drop
        this.fileHandler.setupDragAndDrop(uploadArea, (files) => {
            this.handleSplitFile(files[0]);
        });

        // Setup file selection
        browseBtn.addEventListener('click', () => fileInput.click());
        this.fileHandler.handleFileSelection(fileInput, (files) => {
            if (files.length > 0) {
                this.handleSplitFile(files[0]);
            }
        });

        // Setup split button
        splitBtn.addEventListener('click', () => this.handleSplitOperation());

        // Setup page selection buttons
        selectAllBtn.addEventListener('click', () => this.selectAllPages());
        deselectAllBtn.addEventListener('click', () => this.deselectAllPages());
        addPagesBtn.addEventListener('click', () => this.addBlankPages());
    }

    // Handle merge files
    async handleMergeFiles(files) {
        try {
            await this.fileHandler.addFilesToMerge(files);
            this.updateMergeFilesList();
            this.showNotification('success', 'Files Added', `${files.length} file(s) added successfully`);
        } catch (error) {
            this.showNotification('error', 'Error', error.message);
        }
    }

    // Update merge files list display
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
        
        this.fileHandler.mergeFiles.forEach((fileData, index) => {
            const fileItem = this.createFileItem(fileData, index);
            filesList.appendChild(fileItem);
        });

        this.setupDragAndDropForFiles();
    }

    // Create file item element
    createFileItem(fileData, index) {
        const div = document.createElement('div');
        div.className = 'file-item';
        div.dataset.fileId = fileData.id;
        div.draggable = true;

        div.innerHTML = `
            <div class="file-icon ${fileData.fileType}">
                <i class="fas ${fileData.icon}"></i>
            </div>
            <div class="file-info">
                <div class="file-name">${fileData.name}</div>
                <div class="file-details">${fileData.formattedSize} • ${fileData.fileType.toUpperCase()}</div>
            </div>
            <div class="file-actions">
                <button class="file-action-btn preview" title="Preview">
                    <i class="fas fa-eye"></i>
                </button>
                <button class="file-action-btn delete" title="Remove">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        `;

        // Add event listeners
        const previewBtn = div.querySelector('.preview');
        const deleteBtn = div.querySelector('.delete');

        previewBtn.addEventListener('click', () => this.previewFile(fileData));
        deleteBtn.addEventListener('click', () => this.removeFile(fileData.id));

        // Setup drag events
        div.addEventListener('dragstart', (e) => this.handleDragStart(e, index));
        div.addEventListener('dragover', (e) => this.handleDragOver(e));
        div.addEventListener('drop', (e) => this.handleDrop(e, index));
        div.addEventListener('dragend', (e) => this.handleDragEnd(e));

        return div;
    }

    // Setup drag and drop for file reordering
    setupDragAndDropForFiles() {
        const fileItems = document.querySelectorAll('.file-item');
        fileItems.forEach(item => {
            item.addEventListener('dragstart', (e) => {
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

    // Get drag after element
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

    // Handle drag start
    handleDragStart(e, index) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/html', e.target.innerHTML);
        this.draggedIndex = index;
    }

    // Handle drag over
    handleDragOver(e) {
        if (e.preventDefault) {
            e.preventDefault();
        }
        e.dataTransfer.dropEffect = 'move';
        return false;
    }

    // Handle drop
    handleDrop(e, dropIndex) {
        if (e.stopPropagation) {
            e.stopPropagation();
        }
        
        if (this.draggedIndex !== dropIndex) {
            this.fileHandler.reorderMergeFiles(this.draggedIndex, dropIndex);
            this.updateMergeFilesList();
        }
        
        return false;
    }

    // Handle drag end
    handleDragEnd(e) {
        e.target.classList.remove('dragging');
    }

    // Update file order after drag and drop
    updateFileOrder() {
        const fileItems = document.querySelectorAll('.file-item');
        const newOrder = [];
        
        fileItems.forEach(item => {
            const fileId = parseFloat(item.dataset.fileId);
            const fileData = this.fileHandler.mergeFiles.find(f => f.id === fileId);
            if (fileData) {
                newOrder.push(fileData);
            }
        });
        
        this.fileHandler.mergeFiles = newOrder;
    }

    // Preview file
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
                
                // Initialize PDF renderer if not already done
                await this.pdfRenderer.initialize();
                
                // Get page count
                const pageCount = await this.pdfRenderer.getPageCount(fileData.file);
                this.currentPreviewPage = 1;
                this.totalPreviewPages = pageCount;
                
                // Add page navigation if multiple pages
                this.addPageNavigation(modalBody, fileData);
                
                // Render first page
                await this.renderPDFPage(fileData.file, 1, canvas);
            }

            modal.style.display = 'block';
        } catch (error) {
            this.showNotification('error', 'Preview Error', error.message);
        }
    }

    // Add page navigation to modal
    addPageNavigation(modalBody, fileData) {
        // Remove existing navigation if any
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
        nextBtn.style.cssText = `
            padding: 0.5rem 1rem;
            border: 1px solid #e5e7eb;
            background: white;
            border-radius: 0.375rem;
            cursor: pointer;
            font-size: 0.875rem;
        `;
        nextBtn.disabled = this.currentPreviewPage === this.totalPreviewPages;

        // Add event listeners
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

    // Update page preview
    async updatePagePreview(file, canvas, prevBtn, nextBtn, pageInfo) {
        try {
            await this.renderPDFPage(file, this.currentPreviewPage, canvas);
            
            // Update navigation state
            prevBtn.disabled = this.currentPreviewPage === 1;
            nextBtn.disabled = this.currentPreviewPage === this.totalPreviewPages;
            pageInfo.textContent = `Page ${this.currentPreviewPage} of ${this.totalPreviewPages}`;
        } catch (error) {
            this.showNotification('error', 'Preview Error', error.message);
        }
    }

    // Render PDF page to canvas
    async renderPDFPage(file, pageNumber, canvas) {
        try {
            await this.pdfRenderer.renderPageToCanvas(file, pageNumber, canvas, 1.5);
        } catch (error) {
            console.error('Error rendering PDF page:', error);
            
            // Fallback to placeholder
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

    // Remove file from merge list
    removeFile(fileId) {
        this.fileHandler.removeFileFromMerge(fileId);
        this.updateMergeFilesList();
        this.showNotification('info', 'File Removed', 'File removed from merge list');
    }

    // Clear all merge files
    clearMergeFiles() {
        this.fileHandler.clearMergeFiles();
        this.updateMergeFilesList();
        this.showNotification('info', 'Cleared', 'All files removed from merge list');
    }

    // Handle merge operation
    async handleMergeOperation() {
        if (!this.fileHandler.canMergeFiles()) {
            this.showNotification('error', 'No Files', 'Please add files to merge');
            return;
        }

        const mergeBtn = document.getElementById('merge-btn');
        const progressContainer = document.getElementById('merge-progress');
        const progressBar = progressContainer.querySelector('.progress-fill');
        const progressText = progressContainer.querySelector('.progress-text');

        try {
            mergeBtn.disabled = true;
            mergeBtn.innerHTML = '<span class="spinner"></span> Merging...';
            progressContainer.style.display = 'block';

            const files = this.fileHandler.getMergeFilesData();
            const mergedPdfBytes = await this.pdfOperations.mergeFiles(files, (progress, text) => {
                progressBar.style.width = `${progress * 100}%`;
                progressText.textContent = text;
            });

            // Generate filename and download
            const filename = this.pdfOperations.generateFilename('merged', 'pdf');
            this.pdfOperations.downloadPDFBytes(mergedPdfBytes, filename);

            this.showNotification('success', 'Merge Complete', `Files merged successfully as ${filename}`);
        } catch (error) {
            this.showNotification('error', 'Merge Failed', error.message);
        } finally {
            mergeBtn.disabled = false;
            mergeBtn.innerHTML = '<i class="fas fa-object-group"></i> Merge Files';
            setTimeout(() => {
                progressContainer.style.display = 'none';
                progressBar.style.width = '0%';
            }, 2000);
        }
    }

    // Handle split file
    async handleSplitFile(file) {
        try {
            await this.fileHandler.addFileForSplit(file);
            await this.displayPDFPages(file);
            this.showNotification('success', 'File Loaded', `${file.name} loaded successfully`);
        } catch (error) {
            this.showNotification('error', 'Error', error.message);
        }
    }

    // Display PDF pages for selection
    async displayPDFPages(file) {
        const splitContainer = document.getElementById('split-container');
        const pagesPreview = document.getElementById('pages-preview');
        const splitBtn = document.getElementById('split-btn');

        try {
            // Initialize PDF renderer if not already done
            await this.pdfRenderer.initialize();
            
            // Get page count
            const pageCount = await this.pdfRenderer.getPageCount(file);
            
            // Create thumbnails using PDF renderer
            const thumbnails = await this.pdfRenderer.createAllThumbnails(file, 150, 200);

            splitContainer.style.display = 'block';
            pagesPreview.innerHTML = '';

            for (let i = 0; i < thumbnails.length; i++) {
                const pageItem = await this.createPageItem(i + 1, thumbnails[i]);
                pagesPreview.appendChild(pageItem);
            }

            splitBtn.disabled = true;
        } catch (error) {
            console.error('Error displaying PDF pages:', error);
            this.showNotification('error', 'Error', error.message);
        }
    }

    // Create page item element
    async createPageItem(pageNumber, thumbnail) {
        const div = document.createElement('div');
        div.className = 'page-item';
        div.dataset.pageNumber = pageNumber;

        div.innerHTML = `
            <div class="page-thumbnail">
                <canvas width="${thumbnail.width}" height="${thumbnail.height}"></canvas>
            </div>
            <div class="page-checkbox">
                <input type="checkbox" id="page-${pageNumber}" value="${pageNumber}">
                <label for="page-${pageNumber}">Page ${pageNumber}</label>
            </div>
        `;

        // Get the canvas element and render the thumbnail
        const canvas = div.querySelector('canvas');
        const ctx = canvas.getContext('2d');
        
        // Draw the thumbnail to the canvas
        ctx.drawImage(thumbnail.canvas, 0, 0);

        const checkbox = div.querySelector('input[type="checkbox"]');
        checkbox.addEventListener('change', () => this.handlePageSelection(pageNumber, checkbox.checked));

        // Add click event to toggle selection
        div.addEventListener('click', (e) => {
            if (e.target.type !== 'checkbox') {
                checkbox.checked = !checkbox.checked;
                this.handlePageSelection(pageNumber, checkbox.checked);
            }
        });

        return div;
    }

    // Handle page selection
    handlePageSelection(pageNumber, isSelected) {
        const pageItem = document.querySelector(`[data-page-number="${pageNumber}"]`);
        const splitBtn = document.getElementById('split-btn');

        if (isSelected) {
            this.selectedPages.add(pageNumber);
            pageItem.classList.add('selected');
        } else {
            this.selectedPages.delete(pageNumber);
            pageItem.classList.remove('selected');
        }

        splitBtn.disabled = this.selectedPages.size === 0;
    }

    // Select all pages
    selectAllPages() {
        const checkboxes = document.querySelectorAll('.page-item input[type="checkbox"]');
        checkboxes.forEach(checkbox => {
            checkbox.checked = true;
            const pageNumber = parseInt(checkbox.value);
            this.handlePageSelection(pageNumber, true);
        });
    }

    // Deselect all pages
    deselectAllPages() {
        const checkboxes = document.querySelectorAll('.page-item input[type="checkbox"]');
        checkboxes.forEach(checkbox => {
            checkbox.checked = false;
            const pageNumber = parseInt(checkbox.value);
            this.handlePageSelection(pageNumber, false);
        });
    }

    // Add blank pages
    async addBlankPages() {
        const pageCount = prompt('How many blank pages would you like to add?', '1');
        if (pageCount && !isNaN(pageCount) && parseInt(pageCount) > 0) {
            try {
                const fileData = this.fileHandler.getSplitFileData();
                const modifiedBytes = await this.pdfOperations.addBlankPages(fileData.file, parseInt(pageCount));
                
                const filename = this.pdfOperations.generateFilename(fileData.name.replace('.pdf', ''), 'with_blank_pages');
                this.pdfOperations.downloadPDFBytes(modifiedBytes, filename);
                
                this.showNotification('success', 'Pages Added', `${pageCount} blank page(s) added successfully`);
            } catch (error) {
                this.showNotification('error', 'Error', error.message);
            }
        }
    }

    // Handle split operation
    async handleSplitOperation() {
        if (this.selectedPages.size === 0) {
            this.showNotification('error', 'No Pages Selected', 'Please select pages to extract');
            return;
        }

        const splitBtn = document.getElementById('split-btn');
        const progressContainer = document.getElementById('split-progress');
        const progressBar = progressContainer.querySelector('.progress-fill');
        const progressText = progressContainer.querySelector('.progress-text');

        try {
            splitBtn.disabled = true;
            splitBtn.innerHTML = '<span class="spinner"></span> Splitting...';
            progressContainer.style.display = 'block';

            const fileData = this.fileHandler.getSplitFileData();
            const selectedPagesArray = Array.from(this.selectedPages).sort((a, b) => a - b);
            
            const splitPdfBytes = await this.pdfOperations.splitPDF(fileData.file, selectedPagesArray, (progress, text) => {
                progressBar.style.width = `${progress * 100}%`;
                progressText.textContent = text;
            });

            // Generate filename and download
            const filename = this.pdfOperations.generateFilename(fileData.name.replace('.pdf', ''), 'split');
            this.pdfOperations.downloadPDFBytes(splitPdfBytes, filename);

            this.showNotification('success', 'Split Complete', `Pages ${selectedPagesArray.join(', ')} extracted successfully`);
        } catch (error) {
            this.showNotification('error', 'Split Failed', error.message);
        } finally {
            splitBtn.disabled = false;
            splitBtn.innerHTML = '<i class="fas fa-cut"></i> Extract Selected Pages';
            setTimeout(() => {
                progressContainer.style.display = 'none';
                progressBar.style.width = '0%';
            }, 2000);
        }
    }

    // Setup modal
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

    // Setup notifications
    setupNotifications() {
        // Notification container is already in the HTML
    }

    // Show notification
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
                <div class="notification-title">${title}</div>
                <div class="notification-message">${message}</div>
            </div>
        `;

        container.appendChild(notification);

        // Auto remove after 5 seconds
        setTimeout(() => {
            notification.style.animation = 'notificationSlideIn 0.3s ease reverse';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, 5000);
    }

    // Update progress bar
    updateProgress(containerId, progress, text) {
        const container = document.getElementById(containerId);
        const progressBar = container.querySelector('.progress-fill');
        const progressText = container.querySelector('.progress-text');

        progressBar.style.width = `${progress * 100}%`;
        progressText.textContent = text;
    }

    // Show/hide loading state
    setLoading(buttonId, loading, originalText = '') {
        const button = document.getElementById(buttonId);
        if (loading) {
            button.disabled = true;
            button.innerHTML = '<span class="spinner"></span> Processing...';
        } else {
            button.disabled = false;
            button.innerHTML = originalText;
        }
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = UIComponents;
}
