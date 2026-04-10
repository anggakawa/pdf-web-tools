class FileHandler {
    constructor() {
        this.supportedFormats = {
            pdf: ['application/pdf'],
            image: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/bmp']
        };
        this.maxFileSize = 50 * 1024 * 1024; // 50MB
        this.mergeFiles = [];
    }

    // Validate file format and size
    validateFile(file, allowedTypes) {
        if (!allowedTypes.includes(file.type)) {
            throw new Error(`Unsupported file format: ${file.type}. Supported formats: ${allowedTypes.join(', ')}`);
        }

        if (file.size > this.maxFileSize) {
            throw new Error(`File size exceeds maximum limit of ${this.formatFileSize(this.maxFileSize)}`);
        }

        return true;
    }

    // Format file size for display
    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    // Get file type category
    getFileType(file) {
        if (this.supportedFormats.pdf.includes(file.type)) {
            return 'pdf';
        } else if (this.supportedFormats.image.includes(file.type)) {
            return 'image';
        }
        return 'unknown';
    }

    // Get file icon based on type
    getFileIcon(file) {
        const fileType = this.getFileType(file);
        switch (fileType) {
            case 'pdf':
                return 'fa-file-pdf';
            case 'image':
                return 'fa-file-image';
            default:
                return 'fa-file';
        }
    }

    // Read file as array buffer
    readFileAsArrayBuffer(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = (e) => reject(new Error('Failed to read file'));
            reader.readAsArrayBuffer(file);
        });
    }

    // Read file as data URL for preview
    readFileAsDataURL(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = (e) => reject(new Error('Failed to read file'));
            reader.readAsDataURL(file);
        });
    }

    // Handle drag and drop events
    setupDragAndDrop(element, callback) {
        element.addEventListener('dragover', (e) => {
            e.preventDefault();
            element.classList.add('dragover');
        });

        element.addEventListener('dragleave', (e) => {
            e.preventDefault();
            element.classList.remove('dragover');
        });

        element.addEventListener('drop', (e) => {
            e.preventDefault();
            element.classList.remove('dragover');
            
            const files = Array.from(e.dataTransfer.files);
            callback(files);
        });
    }

    // Handle file selection
    handleFileSelection(input, callback) {
        input.addEventListener('change', (e) => {
            const files = Array.from(e.target.files);
            if (files.length > 0) {
                callback(files);
            }
        });
    }

    // Add files to merge list
    async addFilesToMerge(files) {
        const allowedTypes = [...this.supportedFormats.pdf, ...this.supportedFormats.image];
        
        for (const file of files) {
            try {
                this.validateFile(file, allowedTypes);
                
                const fileData = {
                    id: crypto.randomUUID(),
                    file: file,
                    name: file.name,
                    size: file.size,
                    type: file.type,
                    fileType: this.getFileType(file),
                    icon: this.getFileIcon(file),
                    formattedSize: this.formatFileSize(file.size)
                };

                this.mergeFiles.push(fileData);
            } catch (error) {
                console.error('Error adding file:', error);
                throw error;
            }
        }

        return this.mergeFiles;
    }

    // Validate a single PDF file and return its metadata
    // Used by Organize, PDF to JPG, Watermark, and Page Numbers tools.
    validatePdfFile(file) {
        this.validateFile(file, this.supportedFormats.pdf);
        return {
            id: crypto.randomUUID(),
            file: file,
            name: file.name,
            size: file.size,
            type: file.type,
            formattedSize: this.formatFileSize(file.size)
        };
    }

    // Remove file from merge list
    removeFileFromMerge(fileId) {
        this.mergeFiles = this.mergeFiles.filter(f => f.id !== fileId);
        return this.mergeFiles;
    }

    // Clear all merge files
    clearMergeFiles() {
        this.mergeFiles = [];
        return this.mergeFiles;
    }

    // Get file preview for images
    async getImagePreview(file) {
        if (this.getFileType(file) !== 'image') {
            throw new Error('File is not an image');
        }

        try {
            const dataUrl = await this.readFileAsDataURL(file);
            return dataUrl;
        } catch (error) {
            console.error('Error creating image preview:', error);
            throw error;
        }
    }

    // Reorder files in merge list
    reorderMergeFiles(fromIndex, toIndex) {
        const [movedFile] = this.mergeFiles.splice(fromIndex, 1);
        this.mergeFiles.splice(toIndex, 0, movedFile);
        return this.mergeFiles;
    }

    // Get total size of merge files
    getTotalMergeSize() {
        return this.mergeFiles.reduce((total, file) => total + file.size, 0);
    }

    // Check if merge operation is possible
    canMergeFiles() {
        return this.mergeFiles.length > 0;
    }

    // Get file count by type
    getFileCounts() {
        const counts = {
            pdf: 0,
            image: 0,
            total: this.mergeFiles.length
        };

        this.mergeFiles.forEach(file => {
            if (file.fileType === 'pdf') counts.pdf++;
            else if (file.fileType === 'image') counts.image++;
        });

        return counts;
    }

    // Export merge files data for processing
    getMergeFilesData() {
        return this.mergeFiles.map(file => ({
            id: file.id,
            name: file.name,
            type: file.type,
            fileType: file.fileType,
            size: file.size,
            file: file.file
        }));
    }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = FileHandler;
}
