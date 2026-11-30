# MedGuard REST API Reference

## 1. Overview & Conventions

The MedGuard backend exposes a RESTful JSON API.
- **Base URL (Local)**: `http://localhost:5000`
- **Base URL (Production)**: `https://medguard-api-8cz1.onrender.com`
- **Content-Type**: `application/json` (except PDF report streaming: `application/pdf`)
- **Authentication**: Bearer Token in HTTP header:
  ```http
  Authorization: Bearer <jwt_access_token>
  ```

---

## 2. Health & Status Endpoints

### 2.1 Service Overview
- **`GET /`**
- **Auth**: None
- **Response `200 OK`**:
```json
{
  "name": "MedGuard Caregiver API",
  "status": "online",
  "version": "0.1.0",
  "endpoints": {
    "health": "/api/health",
    "auth": "/api/auth",
    "medicines": "/api/medicines",
    "check": "/api/check",
    "patients": "/api/patients"
  }
}
```

### 2.2 Health Probe
- **`GET /api/health`**
- **Auth**: None
- **Response `200 OK`**:
```json
{
  "status": "ok",
  "service": "medguard-api"
}
```

---

## 3. Authentication Endpoints (`/api/auth`)

### 3.1 Register Caregiver
- **`POST /api/auth/register`**
- **Request Body**:
```json
{
  "email": "caregiver@example.com",
  "password": "Password123!",
  "name": "Sunita Sharma"
}
```
- **Response `201 Created`**:
```json
{
  "user": {
    "id": "c1f108be-23e5-4702-8610-d790f9b6cb01",
    "email": "caregiver@example.com",
    "name": "Sunita Sharma"
  },
  "tokens": {
    "accessToken": "eyJhbGciOi...",
    "refreshToken": "eyJhbGciOi..."
  }
}
```

### 3.2 Login Caregiver
- **`POST /api/auth/login`**
- **Request Body**:
```json
{
  "email": "caregiver@example.com",
  "password": "Password123!"
}
```
- **Response `200 OK`**: Returns user profile and newly signed access & refresh tokens.

### 3.3 Rotate Refresh Token
- **`POST /api/auth/refresh`**
- **Request Body**:
```json
{
  "refreshToken": "eyJhbGciOi..."
}
```
- **Response `200 OK`**: Returns refreshed `accessToken` and rotated `refreshToken`. Previous refresh token is invalidated.

### 3.4 Logout Caregiver
- **`POST /api/auth/logout`**
- **Auth**: Bearer Token
- **Request Body**:
```json
{
  "refreshToken": "eyJhbGciOi..."
}
```
- **Response `200 OK`**: Revokes the refresh token from database.

### 3.5 Delete Account
- **`DELETE /api/auth/account`**
- **Auth**: Bearer Token
- **Request Body**: `{"password": "Password123!"}`
- **Response `200 OK`**: Cascades and permanently deletes caregiver profile, associated patients, regimens, and refresh tokens.

---

## 4. Medicine Search & Normalization (`/api/medicines`)

### 4.1 Search Medicine Brands
- **`GET /api/medicines/search?q={query}`**
- **Auth**: Bearer Token
- **Example**: `GET /api/medicines/search?q=dolo`
- **Response `200 OK`**:
```json
[
  {
    "id": 101,
    "brand_name": "Dolo 650",
    "manufacturer": "Micro Labs Ltd",
    "dosage_form": "Tablet",
    "strength": "650mg",
    "ingredients": [
      {
        "ingredient_id": 1,
        "name": "paracetamol",
        "strength_mg": 650
      }
    ]
  }
]
```

### 4.2 Normalize OCR Raw Candidates
- **`POST /api/medicines/normalize`**
- **Auth**: Bearer Token
- **Request Body**:
```json
{
  "candidates": ["Pan-D", "Shelcal 500", "UnknownMedicineX"]
}
```
- **Response `200 OK`**:
```json
{
  "matched": [
    {
      "brandId": 204,
      "brandName": "Pan-D",
      "ingredients": ["pantoprazole", "domperidone"]
    },
    {
      "brandId": 112,
      "brandName": "Shelcal 500",
      "ingredients": ["calcium carbonate", "vitamin d3"]
    }
  ],
  "unrecognized": ["UnknownMedicineX"]
}
```

---

## 5. Polypharmacy Safety Engine (`/api/check`)

### 5.1 Run Comprehensive Safety Check
- **`POST /api/check`**
- **Auth**: Bearer Token
- **Rate Limit**: 30 requests/minute
- **Request Body**:
```json
{
  "patientId": "7c4f691b-c725-429f-a2e7-eb85e50fc501",
  "confirmedMedicines": [
    {
      "brandId": 105,
      "doseAmount": "1",
      "doseUnit": "tablet",
      "dosesPerDay": 1,
      "isPrn": false,
      "frequencyText": "Once daily with dinner",
      "timingSchedule": {
        "morning": false,
        "afternoon": false,
        "evening": true,
        "bedtime": false
      }
    },
    {
      "brandId": 108,
      "doseAmount": "1",
      "doseUnit": "tablet",
      "dosesPerDay": 1,
      "isPrn": false,
      "frequencyText": "Once daily after breakfast",
      "timingSchedule": {
        "morning": true,
        "afternoon": false,
        "evening": false,
        "bedtime": false
      }
    }
  ],
  "unrecognized": []
}
```

- **Response `200 OK`**:
```json
{
  "status": "success",
  "summary": {
    "totalMedicines": 2,
    "majorFindings": 1,
    "moderateFindings": 0,
    "minorFindings": 0,
    "infoFindings": 0,
    "unrecognizedCount": 0
  },
  "findings": [
    {
      "ruleId": "DDI-WAR-ASP-01",
      "type": "interaction",
      "severity": "major",
      "title": "Major Bleeding Risk: Warfarin + Aspirin",
      "medicinesInvolved": ["Warf 5", "Ecosprin 75"],
      "clinicalMechanism": "Concurrent administration of oral anticoagulant (Warfarin) and antiplatelet agent (Aspirin) significantly amplifies gastrointestinal and systemic bleeding risks.",
      "caregiverAction": "Contact prescribing physician immediately to confirm if concurrent use is intended. Monitor closely for unusual bruising, dark stools, or gum bleeding.",
      "sourceAttribution": "MedGuard sample data (not clinically verified)"
    }
  ],
  "evaluatedAt": "2026-11-30T14:15:00.000Z"
}
```

---

## 6. Patient Profile Management (`/api/patients`)

### 6.1 List Monitored Elders
- **`GET /api/patients`**
- **Auth**: Bearer Token
- **Response `200 OK`**: Array of patient profiles belonging strictly to the authenticated caregiver.

### 6.2 Create Elder Profile
- **`POST /api/patients`**
- **Auth**: Bearer Token
- **Request Body**:
```json
{
  "name": "Ramesh Sharma",
  "dateOfBirth": "1952-04-12",
  "gender": "male",
  "bloodGroup": "B+",
  "emergencyContact": "+91 98765 43210",
  "allergies": ["penicillin", "aspirin"],
  "chronicConditions": ["HYPERTENSION", "CKD"]
}
```
- **Response `201 Created`**: Returns created patient object.

### 6.3 Update Elder Profile
- **`PUT /api/patients/:id`**
- **Auth**: Bearer Token
- **Response `200 OK`**: Returns updated patient record.

### 6.4 Delete Elder Profile
- **`DELETE /api/patients/:id`**
- **Auth**: Bearer Token
- **Response `200 OK`**: Cascades and deletes elder profile and active medicines.

---

## 7. Patient Medicine Regimen & Schedule

### 7.1 Add Medicine to Regimen
- **`POST /api/patients/:id/medicines`**
- **Auth**: Bearer Token
- **Request Body**:
```json
{
  "brandId": 105,
  "doseAmount": "1",
  "doseUnit": "tablet",
  "dosesPerDay": 1,
  "isPrn": false,
  "timingSchedule": {
    "morning": true,
    "afternoon": false,
    "evening": false,
    "bedtime": false
  },
  "instructions": "Take after breakfast with warm water"
}
```
- **Response `201 Created`**

### 7.2 Remove Medicine from Regimen
- **`DELETE /api/patients/:patientId/medicines/:medicineId`**
- **Auth**: Bearer Token
- **Response `200 OK`**

---

## 8. Clinical PDF Report (`/api/patients/:id/report.pdf`)

- **`GET /api/patients/:id/report.pdf`**
- **Auth**: Bearer Token
- **Response `200 OK`**:
  - `Content-Type`: `application/pdf`
  - `Content-Disposition`: `attachment; filename="MedGuard_Clinical_Report_{patient_name}.pdf"`
- **Contents**:
  - Patient demographics (Age, Gender, Blood group, Emergency Contact).
  - Documented Allergies & Chronic Conditions.
  - Active Daily Medication Regimen (Morning, Afternoon, Evening, Bedtime).
  - Identified Polypharmacy Findings categorized by severity.
  - Doctor handover sign-off block.
