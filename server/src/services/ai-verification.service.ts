import fs from 'fs';

export interface AIVerificationResult {
  verdict: 'LEGIT' | 'SUSPICIOUS' | 'INVALID' | 'MANUAL_REVIEW';
  confidence: number;
  documentTypeDetected: string;
  extractedName: string | null;
  extractedNumber: string | null;
  extractedExpiry: string | null;
  isExpired: boolean;
  nameMatchesCustomer: boolean;
  tamperingDetected: boolean;
  analysisSummary: string;
  recommendation: 'APPROVE' | 'MANUAL_REVIEW' | 'REJECT';
  engine: 'GEMINI_VISION' | 'MANUAL_REVIEW_ONLY';
}

const SLOT_LABELS: Record<string, string> = {
  LTMS_QR: 'LTO LTMS Portal QR Code',
  DIGITAL_LICENSE: "LTO Digital Driver's License",
  PHYSICAL_LICENSE: "Philippine Physical Driver's License",
  SECONDARY_ID: 'Secondary Philippine Government ID',
  SELFIE_WITH_LICENSE: "Customer Selfie Holding Driver's License",
};

/**
 * Analyzes an uploaded ID/document using Google Gemini Vision when GEMINI_API_KEY is configured.
 * When no API key is configured (or file cannot be read), returns an HONEST MANUAL_REVIEW status
 * instead of fabricating fake "LEGIT 95%" scores.
 */
export async function verifyDocumentLegitimacy(
  filePath: string,
  mimeType: string,
  requirementTypeCode: string,
  customerName: string,
  fileBuffer?: Buffer | null
): Promise<AIVerificationResult> {
  const geminiApiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  const label = SLOT_LABELS[requirementTypeCode] || requirementTypeCode;

  if (!geminiApiKey) {
    return {
      verdict: 'MANUAL_REVIEW',
      confidence: 0,
      documentTypeDetected: label,
      extractedName: null,
      extractedNumber: null,
      extractedExpiry: null,
      isExpired: false,
      nameMatchesCustomer: false,
      tamperingDetected: false,
      analysisSummary:
        'AI Vision scanner is not connected yet (GEMINI_API_KEY is not set on the server). Please inspect this photo manually and check the original physical ID at pick-up.',
      recommendation: 'MANUAL_REVIEW',
      engine: 'MANUAL_REVIEW_ONLY',
    };
  }

  let buffer: Buffer | null = fileBuffer && fileBuffer.length > 0 ? fileBuffer : null;
  if (!buffer && filePath && fs.existsSync(filePath)) {
    try {
      buffer = fs.readFileSync(filePath);
    } catch {
      buffer = null;
    }
  }

  if (!buffer || buffer.length === 0) {
    return {
      verdict: 'MANUAL_REVIEW',
      confidence: 0,
      documentTypeDetected: label,
      extractedName: null,
      extractedNumber: null,
      extractedExpiry: null,
      isExpired: false,
      nameMatchesCustomer: false,
      tamperingDetected: false,
      analysisSummary: 'Could not read image data for AI Vision scan. Please inspect the uploaded photo manually.',
      recommendation: 'MANUAL_REVIEW',
      engine: 'MANUAL_REVIEW_ONLY',
    };
  }

  const base64Data = buffer.toString('base64');
  const supportedMime =
    mimeType && (mimeType.startsWith('image/') || mimeType === 'application/pdf') ? mimeType : 'image/jpeg';
  const todayIso = new Date().toISOString().slice(0, 10);

  const prompt = `You are a strict Philippine Document Authenticator & Fraud Detection AI for Custoworks Car Rental Services (Naga City, Philippines).
Analyze this uploaded file for requirement slot: "${requirementTypeCode}" (${label}).
Expected customer full name: "${customerName}".
Today's date: ${todayIso}.

Strict Verification Rules:
1. Verify the image actually matches the expected slot:
   - PHYSICAL_LICENSE: Genuine Philippine LTO Driver's License card (front or back) with authentic LTO layout, fields, and fonts.
   - DIGITAL_LICENSE: Official LTO LTMS Digital Driver's License screenshot.
   - LTMS_QR: Official LTO LTMS Portal QR code / profile screenshot.
   - SECONDARY_ID: Recognized Philippine ID (Passport, PhilSys National ID, UMID, SSS, PhilHealth, PRC, Postal, Voter's, TIN, Company/School ID).
   - SELFIE_WITH_LICENSE: A real person visibly holding a driver's license card beside their face.
   - If the image is blank, blurry/unreadable, a random photo, meme, screenshot of something else, or wrong document type -> verdict MUST be "INVALID" or "SUSPICIOUS".
2. Check for signs of tampering or forgery: mismatched fonts, uneven text alignment, obvious Photoshop edits, pasted face photo, fake generator templates.
3. Read visible fields: Full Name, Document/License Number, Expiration Date. Do NOT invent or guess fields that are not clearly visible (return null if unreadable).
4. Compare the expiration date against today (${todayIso}) to set isExpired.
5. Compare extracted name against expected customer "${customerName}" (allow minor middle-initial differences).

Return ONLY raw JSON (no markdown fences):
{
  "verdict": "LEGIT" | "SUSPICIOUS" | "INVALID",
  "confidence": number between 0 and 100,
  "documentTypeDetected": string,
  "extractedName": string or null,
  "extractedNumber": string or null,
  "extractedExpiry": string or null,
  "isExpired": boolean,
  "nameMatchesCustomer": boolean,
  "tamperingDetected": boolean,
  "analysisSummary": "Honest 1-2 sentence explanation of what you actually see in the photo and any red flags",
  "recommendation": "APPROVE" | "MANUAL_REVIEW" | "REJECT"
}`;

  const modelsToTry = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  let lastErr = '';

  for (const model of modelsToTry) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  {
                    inlineData: {
                      mimeType: supportedMime,
                      data: base64Data,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if (!response.ok) {
        lastErr = `${model}: HTTP ${response.status}`;
        continue;
      }

      const json: any = await response.json();
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        lastErr = `${model}: empty response`;
        continue;
      }

      const cleanJson = String(rawText).replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsed = JSON.parse(cleanJson);
      const validVerdicts = ['LEGIT', 'SUSPICIOUS', 'INVALID'] as const;
      const verdict = (validVerdicts as readonly string[]).includes(parsed.verdict)
        ? (parsed.verdict as 'LEGIT' | 'SUSPICIOUS' | 'INVALID')
        : 'SUSPICIOUS';

      return {
        verdict,
        confidence: Math.max(0, Math.min(100, Number(parsed.confidence) || 0)),
        documentTypeDetected: parsed.documentTypeDetected || label,
        extractedName: parsed.extractedName || null,
        extractedNumber: parsed.extractedNumber || null,
        extractedExpiry: parsed.extractedExpiry || null,
        isExpired: Boolean(parsed.isExpired),
        nameMatchesCustomer: Boolean(parsed.nameMatchesCustomer),
        tamperingDetected: Boolean(parsed.tamperingDetected),
        analysisSummary: parsed.analysisSummary || 'Analyzed by Google Gemini Vision AI.',
        recommendation:
          parsed.recommendation === 'APPROVE' || parsed.recommendation === 'REJECT'
            ? parsed.recommendation
            : 'MANUAL_REVIEW',
        engine: 'GEMINI_VISION',
      };
    } catch (err: any) {
      lastErr = `${model}: ${err?.message || 'request failed'}`;
    }
  }

  console.error('[AI Verification] Gemini API failed:', lastErr);
  return {
    verdict: 'MANUAL_REVIEW',
    confidence: 0,
    documentTypeDetected: label,
    extractedName: null,
    extractedNumber: null,
    extractedExpiry: null,
    isExpired: false,
    nameMatchesCustomer: false,
    tamperingDetected: false,
    analysisSummary: `Gemini Vision scan could not complete (${lastErr || 'API unavailable'}). Please inspect this ID manually.`,
    recommendation: 'MANUAL_REVIEW',
    engine: 'MANUAL_REVIEW_ONLY',
  };
}
