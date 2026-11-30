# MedGuard System Architecture & Design

## 1. Executive Summary

**MedGuard** is an offline-capable, privacy-first web platform engineered for family caregivers managing complex daily medication regimens for elderly dependents. It addresses the critical public health challenge of **polypharmacy**—where patients concurrently take multiple medications that may interact harmfully, exceed geriatric dosing thresholds, or conflict with chronic medical conditions.

The system is architected around two core engineering principles:
1. **Zero-Cloud OCR Privacy**: Medication strip scanning happens 100% on-device inside a sandboxed browser Web Worker using compiled WebAssembly (WASM). No packaging photos or prescription labels are ever transmitted to an external server.
2. **100% Deterministic Safety Engine**: Clinical interaction evaluations are completely isolated from Large Language Model (LLM) unpredictability or hallucinations. Safety rules execute via pure mathematical logic, canonical sorting, and relational database constraints.

---

## 2. High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph Client["Frontend Client (Browser / PWA)"]
        UI["React 18 Single Page Application<br/>(Tailwind CSS, Bilingual EN/HI)"]
        OCRWorker["Tesseract.js Web Worker (WASM)<br/>Local Image Preprocessing & OCR"]
        FuseSearch["Fuse.js Fuzzy Matcher<br/>Catalog Indexing"]
        ConfirmUI["Confirm-Before-Check Guardrail<br/>(Caregiver Validation UI)"]
        UI --> OCRWorker
        OCRWorker --> FuseSearch
        FuseSearch --> ConfirmUI
    end

    subgraph CloudAPI["Backend Services (Render.com)"]
        ExpressApp["Express 5 REST API<br/>(Node.js ES Modules)"]
        RateLimiter["express-rate-limit & Helmet"]
        JWTAuth["JWT Access & Revocable Refresh Auth"]
        SafetyEngine["Deterministic Safety Engine<br/>(9 Pure In-Memory Checkers)"]
        PDFGen["PDFKit Doctor Handover Generator"]
        
        ExpressApp --> RateLimiter
        ExpressApp --> JWTAuth
        ExpressApp --> SafetyEngine
        ExpressApp --> PDFGen
    end

    subgraph DataLayer["Persistence Layer (Supabase PostgreSQL)"]
        Pooler["Supavisor IPv4 Connection Pooler (Port 5432/6543)"]
        PostgresDB["PostgreSQL Database (21 Relational Tables)"]
        RLS["Row-Level Security (RLS) Policies<br/>(Caregiver Isolation Boundary)"]
        
        Pooler --> PostgresDB
        PostgresDB --> RLS
    end

    ConfirmUI -- "HTTPS REST (Bearer JWT)" --> ExpressApp
    UI -- "Fetch Regimen & Safety Reports" --> ExpressApp
    ExpressApp -- "pg Pool / withUserTransaction" --> Pooler
```

---

## 3. Component Architecture

### 3.1 Frontend Layer (`client/`)
- **Framework**: React 18, React Router v6, Vite 6.
- **Styling**: Tailwind CSS v3 with dynamic font scaling (`TextScaleContext`) and high-contrast clinical color tokens.
- **Bilingual Internationalization**: Context-driven switching between English and Hindi (`client/src/locales/en.js`, `hi.js`).
- **OCR Web Worker**: Sandboxed execution of `Tesseract.js` version 7. Compiled `.wasm` binaries and `eng.traineddata` are self-hosted in `client/public/tesseract/`.
- **Image Preprocessing**: HTML5 Canvas contrast normalization, thresholding, and packaging watermark noise filtering (`client/src/ocr/imagePreprocessor.js`).

### 3.2 Backend API Layer (`server/`)
- **Runtime**: Node.js v18+ running native ES Modules (`"type": "module"`).
- **Framework**: Express 5.
- **Security Middlewares**:
  - `cors`: Configured with origin reflection to securely support custom production domains (Vercel, Render) with credentials.
  - `express-rate-limit`: Prevents brute-force on authentication and search endpoints.
  - `bcryptjs`: Password hashing with salt rounds.
  - `jsonwebtoken`: Dual-token architecture (short-lived 15-minute access token, rotated 7-day refresh token stored in PostgreSQL).
- **PDF Generation**: Native streaming clinical summary PDF generation using `pdfkit`.

### 3.3 The Safety Evaluation Engine (`server/engine/`)
The engine is completely stateless and side-effect free:
- **Zero Database Calls Inside Checkers**: The engine receives structured in-memory datasets (`patient`, `medicines`, `rules`, `allergies`, `conditions`) gathered by the route controller and returns structured finding objects.
- **Deterministic Pipeline**: Executes sequentially across 9 independent checkers.

### 3.4 Data & Security Layer (`db/`)
- **PostgreSQL**: Hosted on Supabase with 21 relational tables.
- **Defense-in-Depth Row-Level Security (RLS)**:
  - Application query filtering (`WHERE caregiver_id = $1`).
  - Database-enforced RLS policies via `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`.
  - Transaction-scoped identity using `SET LOCAL app.current_user_id = '<uuid>'`.
  - Separate `medguard_app` non-owner role ensuring least-privilege access.

---

## 4. End-to-End Data Flows

### 4.1 On-Device OCR & Confirmation Flow
```mermaid
sequenceDiagram
    autonumber
    actor Caregiver
    participant Browser as Browser UI
    participant Worker as WASM Web Worker
    participant API as MedGuard API
    participant DB as PostgreSQL

    Caregiver->>Browser: Selects/captures blister strip photo
    Browser->>Worker: Offload image bytes to Web Worker
    Worker->>Worker: Canvas contrast enhancement & thresholding
    Worker->>Worker: Tesseract OCR extracts raw text
    Worker->>Browser: Return raw extracted tokens
    Browser->>Browser: Fuse.js fuzzy matches against brand catalog
    Browser->>API: POST /api/medicines/normalize (candidate names)
    API->>DB: Query brand_catalog & ingredient_synonyms
    DB-->>API: Active ingredients & dosages
    API-->>Browser: Normalized medicine profiles
    Browser->>Caregiver: Displays ConfirmMedicinesPage (Caregiver confirms/edits)
    Caregiver->>Browser: Clicks "Save to Profile & Run Safety Check"
```

### 4.2 Safety Check Flow
```mermaid
sequenceDiagram
    autonumber
    actor Caregiver
    participant API as /api/check Controller
    participant Engine as Safety Engine
    participant DB as PostgreSQL

    Caregiver->>API: POST /api/check (patientId, brandIds)
    API->>DB: Load patient conditions, allergies, and brand ingredients
    DB-->>API: Patient clinical profile & formulations
    API->>Engine: evaluatePatientSafety(payload, rules)
    Engine->>Engine: 1. Normalization & synonym resolution
    Engine->>Engine: 2. Duplicate active ingredient & class check
    Engine->>Engine: 3. Pairwise DDI matrix lookup (A < B)
    Engine->>Engine: 4. Administration timing spacing check
    Engine->>Engine: 5. Allergy & cross-sensitivity check
    Engine->>Engine: 6. Chronic disease contraindication check
    Engine->>Engine: 7. Beers Criteria geriatric check (age >= 65)
    Engine->>Engine: 8. Dietary & food conflict check
    Engine->>Engine: 9. Age-adjusted daily dose limit check
    Engine-->>API: Structured Findings List (major, moderate, minor, info)
    API-->>Caregiver: Safety Report with actionable caregiver guidance
```

---

## 5. Security & Privacy Guarantees

| Concern | MedGuard Architectural Safeguard |
|---|---|
| **Prescription Photo Privacy** | Executed entirely in the client's browser using WebAssembly. No photos or OCR fragments leave the device. |
| **Data Bleed Between Caregivers** | PostgreSQL Row-Level Security (RLS) ensures even if an API route had a query flaw, the database engine enforces tenant boundaries. |
| **Credential Hijacking** | Access tokens expire in 15 minutes; refresh tokens are stored hashed and rotated on every issuance, revoking previous tokens. |
| **Medical Hallucinations** | Zero LLMs are used for clinical checks. All interaction rules are derived from fixed clinical datasets (DDInter, Beers 2023). |
