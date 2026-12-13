<div align="center">

# ♠️ PDFBlack

**Local-First, Privacy-Focused PDF Tools Suite powered by WebAssembly & Web Workers.**  
*In-browser RAM execution for core PDF tools. Zero paywalls, zero sign-up, and auditable client-side binaries.*

[![Website](https://img.shields.io/badge/Website-pdf--black.com-000000?style=for-the-badge&logo=google-chrome&logoColor=white)](https://pdf-black.com)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![WebAssembly](https://img.shields.io/badge/WebAssembly-Wasm-654FF0?style=for-the-badge&logo=webassembly&logoColor=white)](https://webassembly.org/)
[![Trust Center](https://img.shields.io/badge/Trust-SHA--384_Auditable-2ea44f?style=for-the-badge&logo=shield&logoColor=white)](https://pdf-black.com/en/trust)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)

[**Explore Live App (ES)** »](https://pdf-black.com) · [**English Suite** »](https://pdf-black.com/en) · [**Trust Center** »](https://pdf-black.com/en/trust) · [Report Bug](https://github.com/nereoab/pdf-local-app/issues)

</div>

---

## ⚡ Why PDFBlack?

Most online PDF suites force paywalls after two tasks or require mandatory third-party cloud storage for basic tasks like merging, rotating, redacting, or Bates stamping documents.

**PDFBlack takes a transparent local-first engineering approach:**

- 🛡️ **100% Client-Side Core Tools:** Organizing (merge, split, delete, reorder, rotate, crop), editing (text, watermarks, visual signatures, Bates/reverse numbering), local OCR, AES-256 protection/unlocking, binary redaction, PDF repair, comparison, grayscale, TXT, and HTML tools execute **strictly inside your browser RAM via WebAssembly & Web Workers** with zero document uploads.
- 🔒 **Transparent Hybrid Options:** Compression and Office document conversions (DOCX/XLSX/PPTX/JPG) support local in-browser execution/fallbacks and optional zero-retention encrypted TLS server engines (`/api/compress`, `/api/convert/*`) when high-complexity layout fidelity is selected.
- 🔍 **Verifiable Architecture:** Inspect runtime execution behavior and SHA-384 binary integrity guarantees directly at our [Engineering Methodology](https://pdf-black.com/en/about) and [Trust Center](https://pdf-black.com/en/trust) pages.
- 🚀 **No Paywalls or Arbitrary File Caps:** Client-side tasks run at native device speed without daily task quotas or watermarks.

---

## 🛠️ Key Features & Tools

| Category | Tool | Description | Live Link |
| :--- | :--- | :--- | :--- |
| **Legal & Bates** | **Foliar PDF Judicial / Bates** | Sequential and reverse Bates numbering (`EXP-0001`) directly in browser RAM. | [Launch Tool (ES)](https://pdf-black.com/editar/foliar) · [EN](https://pdf-black.com/en/bates-numbering) |
| **Organize** | **Unir PDF / Merge PDF** | Combine multiple heavy PDFs with interactive Acrobat outlines and duplex mode locally. | [Launch Tool (ES)](https://pdf-black.com/organizar/unir) · [EN](https://pdf-black.com/en/merge-pdf) |
| **Organize** | **Dividir & Eliminar / Split** | Extract page ranges or strip blank duplex scanner sheets client-side. | [Launch Tool (ES)](https://pdf-black.com/organizar/eliminar) · [EN](https://pdf-black.com/en/delete-pdf-pages) |
| **Optimize** | **Comprimir PDF / Compress** | Adaptive stream compression (`<= 200 KB`, `<= 1 MB`) with local RAM + optional TLS mode. | [Launch Tool (ES)](https://pdf-black.com/optimizar/comprimir) · [EN](https://pdf-black.com/en/compress-pdf) |
| **Optimize** | **Censurar PDF / Redact** | True binary PDF content-stream operator sanitization (`Tj`/`TJ` + XMP purge). | [Launch Tool (ES)](https://pdf-black.com/optimizar/censurar) · [EN](https://pdf-black.com/en/redact-pdf) |
| **Convert** | **PDF a Word / Word to PDF** | Bidirectional DOCX conversion with local vector engine and high-fidelity Office fallback. | [Launch Tool (ES)](https://pdf-black.com/convertir/pdf-word) · [EN](https://pdf-black.com/en/pdf-to-word) |
| **Convert** | **PDF a Blanco y Negro** | ITU-R luminance grayscale and pure monochrome conversion in browser RAM. | [Launch Tool (ES)](https://pdf-black.com/convertir/pdf-blanco-negro) · [EN](https://pdf-black.com/en/convert-pdf-to-black-and-white) |
| **Security** | **Proteger & Desbloquear** | Client-side AES-256 password encryption and owner-permission removal. | [Launch Tool (ES)](https://pdf-black.com/optimizar/proteger) · [EN](https://pdf-black.com/en/protect-pdf) |

---

## 🏗️ Architecture & Technology Stack

PDFBlack uses an asynchronous multi-threaded browser pipeline for local document work, complemented by isolated stateless conversion routes when cloud rendering is explicitly chosen:

```
┌────────────────────────────────────────────────────────┐
│                   Browser UI (Next.js 16)              │
└───────────────────────────┬────────────────────────────┘
                            │ Comlink RPC
                            ▼
┌────────────────────────────────────────────────────────┐
│              Dedicated Web Worker Threads              │
│  ┌──────────────────────┐    ┌──────────────────────┐  │
│  │   pdf-lib / Wasm     │    │   ONNX / Tesseract   │  │
│  │  (PDF Manipulation)  │    │     (Local OCR)      │  │
│  └──────────────────────┘    └──────────────────────┘  │
│  ┌──────────────────────┐    ┌──────────────────────┐  │
│  │     OpenXML docx     │    │   Canvas / Fabric    │  │
│  │   (DOCX Generator)   │    │   (Visual Editing)   │  │
│  └──────────────────────┘    └──────────────────────┘  │
└────────────────────────────────────────────────────────┘
```

- **Framework:** [Next.js 16](https://nextjs.org/) (App Router, Multiple Root Layouts & Static Site Generation)
- **Styling:** Tailwind CSS & Framer Motion
- **Worker Concurrency:** [Comlink](https://github.com/GoogleChromeLabs/comlink) for non-blocking Web Worker orchestration
- **PDF Engine:** `pdf-lib` & `pdfjs-dist` compiled with custom stream/binary sanitization utilities
- **Document Generation:** `docx` OpenXML builder with structured layout preservation
- **ML / OCR Inference:** `onnxruntime-web` & Tesseract WASM for local on-device recognition

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (version 20 or later recommended)
- `npm` or `pnpm`

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/nereoab/pdf-local-app.git
   cd pdf-local-app
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Run the development server:
   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome!  
Feel free to check out the [issues page](https://github.com/nereoab/pdf-local-app/issues).

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📄 License

Distributed under the MIT License. See [`LICENSE`](LICENSE) for more information.

---

<div align="center">
Built with ♠️ by <a href="https://pdf-black.com">PDFBlack</a>
</div>
