# JSON/XML Analyzer

A React-based web application for analyzing JSON files and highlighting values that don't appear in their ancestor chains or match content from an uploaded XML file.

## Features

- Upload JSON files to analyze ancestor relationships
- Upload XML files to extract text content (strips HTML tags)
- Highlight JSON values that match XML content in gray
- Highlight JSON values not found in ancestors in red
- Supports drag & drop and click to upload

## Version 1.2.0 (March 16, 2026)

- Added support for XML file input
- XML content is parsed to extract text, stripping HTML tags
- JSON values matching XML content are grayed out in the analysis

## Getting Started

1. Install dependencies: `npm install`
2. Start the development server: `npm run dev`
3. Open http://localhost:5173 in your browser

## Usage

1. Upload an XML file to provide content for matching
2. Upload a JSON file to analyze
3. View the analyzed output with color-coded highlights:
   - Red: Values not in ancestor chain
   - Gray: Values matching XML content
   - Default: Found values
