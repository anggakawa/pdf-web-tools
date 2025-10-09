# PDF Tools - Web-based PDF Manipulation

A modern, client-side web application for merging and splitting PDF files, similar to iLovePDF. Built with vanilla JavaScript and PDF-lib for secure, privacy-focused PDF processing entirely in your browser.

## Features

### 📋 PDF Merge
- Combine multiple PDF files into a single document
- Merge images (JPG, PNG, GIF, BMP) with PDFs
- Drag and drop interface for easy file management
- Reorder files before merging
- Real-time progress tracking

### ✂️ PDF Split
- Extract specific pages from PDF documents
- Select individual pages or ranges
- Add blank pages to existing PDFs
- Visual page preview interface
- Batch page selection

### 🎨 Modern UI/UX
- Responsive design for desktop and mobile
- Dark gradient theme with smooth animations
- Drag and drop file upload
- Real-time notifications
- Keyboard shortcuts for power users

## Demo

Open `index.html` in your web browser to start using the application immediately. No installation required!

## Requirements

- Modern web browser (Chrome, Firefox, Safari, Edge)
- JavaScript enabled
- Internet connection for loading PDF-lib library

## File Support

### Input Formats
- **PDF**: .pdf files
- **Images**: .jpg, .jpeg, .png, .gif, .bmp

### Output Format
- **PDF**: Standard PDF format compatible with all viewers

## Usage Instructions

### Merging PDFs and Images

1. **Switch to Merge Tool**: Click "Merge PDF" in the navigation
2. **Add Files**: 
   - Drag and drop files onto the upload area
   - Or click "Browse Files" to select files
3. **Organize**: Drag files to reorder them (optional)
4. **Preview**: Click the eye icon to preview files (optional)
5. **Merge**: Click "Merge Files" to create your combined PDF
6. **Download**: The merged file will download automatically

### Splitting PDFs

1. **Switch to Split Tool**: Click "Split PDF" in the navigation
2. **Upload PDF**: Drag and drop or browse for a PDF file
3. **Select Pages**: 
   - Click on individual pages to select them
   - Use "Select All" or "Deselect All" for quick selection
4. **Add Pages**: Click "Add Pages" to insert blank pages (optional)
5. **Extract**: Click "Extract Selected Pages" to create your split PDF
6. **Download**: The split file will download automatically

## Keyboard Shortcuts

- `Ctrl/Cmd + M`: Switch to Merge tool
- `Ctrl/Cmd + S`: Switch to Split tool  
- `Ctrl/Cmd + O`: Open file dialog
- `Ctrl/Cmd + Enter`: Execute current operation
- `Escape`: Close modal dialogs

## Technical Details

### Architecture

The application is built with a modular architecture:

```
pdf-tools/
├── index.html              # Main application page
├── css/
│   └── styles.css          # Complete styling
├── js/
│   ├── app.js              # Main application controller
│   ├── file-handler.js     # File management and validation
│   ├── pdf-operations.js   # Core PDF manipulation
│   └── ui-components.js    # User interface logic
└── README.md               # This documentation
```

### Core Technologies

- **PDF-lib**: JavaScript library for PDF manipulation
- **File API**: Browser-native file handling
- **Canvas API**: Image processing and conversion
- **Drag and Drop API**: Intuitive file upload
- **CSS Grid/Flexbox**: Responsive layout

### Security & Privacy

- **Client-side processing**: All files are processed locally in your browser
- **No server uploads**: Your files never leave your device
- **Privacy-focused**: No data collection or tracking
- **Secure processing**: Uses modern browser security features

### Performance Features

- **Streaming processing**: Handles large files efficiently
- **Memory optimization**: Smart memory management
- **Progress indicators**: Real-time feedback
- **Error handling**: Comprehensive error recovery

## Browser Compatibility

| Browser | Version | Support |
|---------|---------|---------|
| Chrome  | 90+     | ✅ Full |
| Firefox | 88+     | ✅ Full |
| Safari  | 14+     | ✅ Full |
| Edge    | 90+     | ✅ Full |

## File Size Limits

- **Maximum file size**: 50MB per file
- **Recommended**: Files under 10MB for best performance
- **Total memory**: Dependent on device capabilities

## Troubleshooting

### Common Issues

**Q: Files won't upload**
- Check file format is supported
- Ensure file size is under 50MB
- Try refreshing the page

**Q: Processing is slow**
- Large files take more time to process
- Close other browser tabs to free memory
- Try with smaller files first

**Q: Download doesn't start**
- Check browser download permissions
- Disable popup blockers for this site
- Try a different browser

**Q: PDF quality is poor**
- Use high-resolution source images
- Check original file quality
- Ensure images aren't overly compressed

### Error Messages

- **"Unsupported file format"**: File type is not supported
- **"File size exceeds maximum limit"**: File is larger than 50MB
- **"Failed to load PDF"**: PDF may be corrupted or password-protected
- **"Insufficient memory"**: Close other tabs or use smaller files

## Development

### Local Development

1. Clone or download the project
2. Serve the files using a local server:
   ```bash
   # Python 3
   python -m http.server 8000
   
   # Node.js
   npx http-server
   
   # PHP
   php -S localhost:8000
   ```
3. Open `http://localhost:8000` in your browser

### Code Structure

- **FileHandler**: Manages file validation, reading, and organization
- **PDFOperations**: Core PDF manipulation using PDF-lib
- **UIComponents**: Handles all user interactions and rendering
- **PDFToolsApp**: Main application controller and initialization

### Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

This project is open source and available under the [MIT License](LICENSE).

## Changelog

### Version 1.0.0
- ✅ Initial release
- ✅ PDF merge functionality
- ✅ PDF split functionality
- ✅ Image to PDF conversion
- ✅ Drag and drop interface
- ✅ Responsive design
- ✅ Progress indicators
- ✅ Error handling
- ✅ Keyboard shortcuts

## Future Features

- [ ] PDF compression
- [ ] Watermarking
- [ ] PDF password protection
- [ ] Batch processing
- [ ] Cloud storage integration
- [ ] Advanced page editing
- [ ] OCR text extraction
- [ ] Form filling

## Support

If you encounter any issues or have suggestions:

1. Check the troubleshooting section above
2. Search existing issues (if on GitHub)
3. Create a new issue with details about the problem
4. Include browser version and error messages

## Acknowledgments

- **PDF-lib**: Amazing JavaScript PDF library
- **Font Awesome**: Icon library
- **Browser APIs**: File API, Canvas API, Drag and Drop API

---

Made with ❤️ for privacy-focused document processing
