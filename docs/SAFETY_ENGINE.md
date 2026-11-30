# MedGuard Clinical Safety Engine Specification

## 1. Engine Philosophy

The MedGuard Safety Engine is designed according to **Zero-Hallucination Deterministic Principles**:
- **Why NOT an LLM for Clinical Checks?**  
  Large Language Models are probabilistic and prone to omissions, inconsistent severity scoring, and phantom drug-drug interactions. In high-stakes geriatric polypharmacy, safety decisions must be **100% reproducible, auditable, and grounded in validated clinical reference rules**.
- **Pure In-Memory Pipeline**:  
  Checkers are pure functions. They perform zero I/O, network requests, or database queries. All relevant patient metadata, medicine formulations, and safety matrices are validated at the route controller level and passed into the pipeline.
- **Negative Finding Rule**:  
  When no interaction or conflict is found between a pair of medicines, MedGuard **never declares the combination "Safe"**. Instead, it explicitly outputs:  
  `"No known interaction found in our data."` with an attribution to sample data vs. clinical data sources.

---

## 2. The 9-Check Deterministic Pipeline

```mermaid
flowchart TD
    Input["Input: Patient Profile + Formulations + Regimen"] --> Step1["1. Normalizer (normalizer.js)"]
    Step1 --> Step2["2. Duplicate Therapy (duplicateChecker.js)"]
    Step2 --> Step3["3. Drug-Drug Interactions (interactionChecker.js)"]
    Step3 --> Step4["4. Administration Timing (timingChecker.js)"]
    Step4 --> Step5["5. Allergy & Cross-Sensitivity (allergyChecker.js)"]
    Step5 --> Step6["6. Disease Contraindications (contraindicationChecker.js)"]
    Step6 --> Step7["7. Beers Criteria Geriatric Check (beersChecker.js)"]
    Step7 --> Step8["8. Food & Dietary Conflicts (foodChecker.js)"]
    Step8 --> Step9["9. Age-Adjusted Daily Dose Limits (doseChecker.js)"]
    Step9 --> Output["Output: Sorted Findings List + Action Guidelines"]
```

---

### Step 1: Normalization & Synonym Resolution (`normalizer.js`)
Commercial Indian medicine brands often use multiple trade names for identical generic molecules (e.g., *Crocin*, *Dolo*, *Calpol* for *Paracetamol*) or multi-ingredient combination formulations (e.g., *Pan-D* = *Pantoprazole* + *Domperidone*).
- **Synonym Expansion**: Resolves trade aliases to canonical lowercase generic chemical names.
- **Combination Splitting**: Expands multi-ingredient drugs into constituent active entities with their individual milligram strengths.
- **Preservation of Unrecognized Items**: If a medicine is not in the recognized catalog, it is **never silently dropped**. It is preserved with an `unrecognized: true` flag and highlighted to the caregiver for manual verification.

---

### Step 2: Duplicate Therapy Detection (`duplicateChecker.js`)
Identifies accidental double-medication, a major hazard when patients consult multiple specialists:
- **Direct Active Ingredient Duplication**: Flags when two or more prescribed brands contain the exact same active ingredient (e.g., *Dolo 650* + *Crocin 500* both delivering Paracetamol).
- **Pharmacological Class Duplication**: Identifies overlapping drugs from the same therapeutic category (e.g., taking *Brufen* (Ibuprofen) alongside *Voveran* (Diclofenac)—both systemic NSAIDs).

---

### Step 3: Pairwise Drug–Drug Interactions (`interactionChecker.js`)
Evaluates all unique pairwise combinations $\binom{N}{2}$ of active ingredients:
- **Canonical Sorting**: Pairs are normalized alphabetically (`ingredient_a < ingredient_b`) so that checking `(Warfarin, Aspirin)` and `(Aspirin, Warfarin)` resolves to the identical rule.
- **Severity Classification**:
  - `major`: Potentially life-threatening; high risk of hospitalization, severe bleeding, or organ toxicity. Requires immediate physician notification.
  - `moderate`: May cause deterioration of patient's clinical status; requires monitoring or dose adjustment.
  - `minor`: Minimal clinical consequence; caregiver awareness advised.
  - `info`: Informational guidance or synergistic combination note.

---

### Step 4: Administration Timing Conflicts (`timingChecker.js`)
Evaluates whether co-administered medicines require a minimum time spacing interval:
- Checks for absorption chelation and pH interference (e.g., *Calcium carbonate* or *Antacids* blocking the absorption of *Thyroxine* or *Fluoroquinolones*).
- Emits caregiver instructions recommending minimum spacing (e.g., *"Separate administration by at least 2 to 4 hours"*).

---

### Step 5: Allergy & Class Cross-Sensitivity (`allergyChecker.js`)
Matches patient-documented drug allergies against prescribed regimens:
- **Direct Match**: Flags when a patient has a documented allergy to the specific active molecule.
- **Class Cross-Sensitivity**: Flags when a patient with a recorded drug class allergy (e.g., *Penicillins*, *Sulfonamides*, *NSAIDs*) is prescribed an agent sharing chemical cross-reactivity.

---

### Step 6: Disease Contraindications (`contraindicationChecker.js`)
Evaluates prescribed drugs against documented chronic conditions using standard codes:
- **Supported Condition Codes**:
  - `CKD`: Chronic Kidney Disease
  - `HEART_FAILURE`: Congestive Heart Failure
  - `ASTHMA`: Bronchial Asthma / COPD
  - `HYPERTENSION`: Essential Hypertension
  - `PEPTIC_ULCER`: Active Peptic Ulcer Disease
  - `DIABETES_T2`: Type 2 Diabetes Mellitus
  - `LIVER_DISEASE`: Chronic Hepatic Impairment
  - `EPILEPSY`: Seizure Disorders
  - `GLAUCOMA`: Narrow-Angle Glaucoma
  - `GOUT`: Hyperuricemia / Gout
- **Clinical Example**: Flagging NSAIDs (e.g., *Diclofenac*) for patients with documented `CKD` or `PEPTIC_ULCER`.

---

### Step 7: Geriatric Beers Criteria (`beersChecker.js`)
Incorporates the **American Geriatrics Society (AGS) 2023 Updated Beers Criteria®**:
- **Age Gate**: Evaluates automatically when `patient.age >= 65` (or calculated from `date_of_birth`).
- **Target Medications**: Flags Potentially Inappropriate Medications (PIMs) in older adults, such as:
  - First-generation antihistamines (sedation, falls, anticholinergic burden).
  - Benzodiazepines and Z-drugs (cognitive impairment, delirium, hip fractures).
  - Long-acting sulfonylureas (prolonged hypoglycemia).
  - Skeletal muscle relaxants.

---

### Step 8: Food & Dietary Interactions (`foodChecker.js`)
Screens for interactions between prescribed medications and common dietary items:
- **Grapefruit / Citrus**: CYP3A4 enzyme inhibition with Statins (*Atorvastatin*, *Simvastatin*) or Calcium Channel Blockers (*Amlodipine*).
- **High-Potassium Foods / Salt Substitutes**: Hyperkalemia risks with ACE Inhibitors / ARBs (*Telmisartan*, *Enalapril*).
- **Dairy / Calcium**: Bioavailability reduction with Tetracyclines or Iron supplements.

---

### Step 9: Age-Adjusted Daily Dose Limits (`doseChecker.js`)
Calculates cumulative daily exposure across all brands delivering a given active ingredient:
- **Scheduled Regimen Summation**: Multiplies single dose strength by daily frequency (`morning + afternoon + evening + bedtime`).
- **Geriatric Dose Reduction**: Applies conservative geriatric ceiling limits. For example:
  - Standard adult *Paracetamol* maximum: $4000\text{ mg/day}$.
  - Geriatric ($\ge 65$ yrs) limit: $3000\text{ mg/day}$ to mitigate hepatotoxicity risks.
- **PRN (As-Needed) Guardrail**: When a medicine is marked `is_prn: true`, the engine explicitly reports:
  > *"Cannot calculate a fixed daily total for as-needed (PRN) medicine. Verify with doctor that maximum safe limits are not exceeded."*

---

## 3. Finding Object Schema

Every check output adheres to a strict, standardized JSON contract:

```typescript
interface SafetyFinding {
  ruleId: string;                     // e.g. "DDI-WAR-ASP-01"
  type: "interaction" | "duplicate" | "allergy" | "contraindication" | "beers" | "timing" | "food" | "dose";
  severity: "major" | "moderate" | "minor" | "info";
  title: string;                      // Plain-language heading for caregivers
  medicinesInvolved: string[];        // Array of brand / ingredient names
  clinicalMechanism: string;          // Clinical pharmacological explanation
  caregiverAction: string;            // Plain-English guidance directing professional consultation
  sourceAttribution: string;         // e.g. "MedGuard sample data (not clinically verified)"
}
```
