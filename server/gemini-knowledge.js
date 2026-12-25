/* Grounded Netra AI knowledge base, strict guardrails, sensitive-data redactor,
 * and tool definitions for Prayagi Store & Services (prayagi-store-and-services.github.io).
 * Pure, zero-secret, unit-testable module.
 */

export const SHOP_INFO = {
  name: 'Prayagi Store & Services',
  assistantName: 'Netra AI',
  assistantNameHi: 'नेत्रा AI',
  phone: '92359 39809',
  hoursHi: 'सोमवार से शनिवार, सुबह 9:30 से दोपहर 2:00 और शाम 4:30 से रात 8:00, रविवार बंद',
  hoursEn: 'Monday to Saturday, 9:30 AM to 2:00 PM and 4:30 PM to 8:00 PM, Sunday closed',
  address: 'Shop No 2, Vinod Mahra Market, Sangam Road, near Arail Primary School, Naini, Prayagraj 211008',
};

// Strictly ONLY the 9 allowed homepage "सेवाएँ" services verified on 25 December 2026.
// Do NOT add Caste, Income, Domicile, Police Verification, Consulting, e-Shram,
// scholarship, birth/death certificate, Aadhaar update, or GST registration here.
export const ALLOWED_SERVICE_IDS = ['01', '02', '03', '04', '05', '06', '07', '08', '09'];

const ALLOWED_SERVICE_LABELS = {
  '01': 'PAN card application help (listed fee: ₹150)',
  '02': 'IRCTC CSC rail ticket booking',
  '03': 'Insurance through POSP',
  '04': 'Ayushman help',
  '05': 'Passport application help',
  '06': 'Vehicle PUC',
  '07': 'Driving licence and RTO help',
  '08': 'Voter ID help',
  '09': 'Print service',
};

export function stripHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#8377;/g, '₹')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractServiceDetailsFromHtml(html) {
  const out = [];
  const regex = /<div class="svc-card[^"]*" id="svc-(\d+)"[\s\S]*?<span class="svc-title">([^<]+)<\/span>[\s\S]*?<div class="svc-detail service-detail" hidden id="service-\d+">([\s\S]*?)<\/div><\/div>/g;
  let match;
  while ((match = regex.exec(String(html || ''))) !== null) {
    const id = match[1];
    if (!ALLOWED_SERVICE_IDS.includes(id)) continue;
    out.push({
      id,
      title: stripHtml(match[2]),
      details: stripHtml(match[3]).slice(0, 750),
    });
  }
  return out;
}

export function parseFaqDataFromJs(jsText) {
  const m = String(jsText || '').match(/window\.__faqData\s*=\s*(\[[\s\S]*\]);/);
  if (!m) return [];
  try {
    const parsed = JSON.parse(m[1]);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function buildWebsiteKnowledge({ serviceDetails = [] } = {}) {
  const allowedServices = ALLOWED_SERVICE_IDS.map((id) => {
    const found = serviceDetails.find((s) => s.id === id);
    const label = ALLOWED_SERVICE_LABELS[id];
    const details = found ? found.details : 'Document list and fee: check homepage सेवाएँ section or ask at the counter.';
    return `- Service ${id}: ${label}\n  Website text: ${details}`;
  }).join('\n');

  return [
    'VERIFIED WEBSITE DATA — PRAYAGI STORE & SERVICES (verified 25 December 2026):',
    `Shop Name: ${SHOP_INFO.name}`,
    `Phone: ${SHOP_INFO.phone}`,
    `Timings: ${SHOP_INFO.hoursEn} (${SHOP_INFO.hoursHi})`,
    `Address: ${SHOP_INFO.address}`,
    '',
    'THE ONLY 11 ALLOWED TOPICS ON THIS WEBSITE:',
    '1. Homepage section "सेवाएँ" (/#services) — The actual work happens at the counter. Nothing is applied online from the site:\n' + allowedServices,
    '2. Appointment request on homepage section "अपॉइंटमेंट" (/#booking): customer fills name, email, WhatsApp number, and message; it reaches the shop by email. It is a REQUEST, NOT a confirmed booking. Customer gets a receipt number by email ONLY after the shop confirms the slot.',
    '3. Availability calendar on the homepage: shows which days the shop is open or closed.',
    '4. Token booking at /token/: customer creates a token and receives a token number to show at the counter.',
    '5. Document tools at /tools/: photo resize with KB limits, signature and thumb impression, photo plus signature in one file, JPG or PNG to PDF, PDF merge, PDF split, QR code, age and date difference, GST calculator, percentage and CGPA, EMI calculator, ID card print, passport photo sheet, 4x6 photo print, name and date on a photo, notebook name stickers, resume or CV, bank application, salary slip, bill or invoice, job application, custom form, and Unicode to Krutidev conversion. Every tool runs inside the customer\'s own browser — nothing is uploaded to any server.',
    '6. House number search at /house-number/: 8,515 properties of Ward 47 Arail from the Nagar Nigam house tax record (last matched 22 December 2026). Search by name, relative\'s name, house number, property number, or last four digits of a mobile number.',
    '7. Deleted voters list at /sir-list/ and /ac260/: AC 260 Karchhana parts 1 to 10, 5,894 entries. Search by EPIC number or name, with the reason printed in the government PDF, and a CSV download.',
    '8. Quick links page at /link/: send a document or message, with shop address and timings.',
    '9. Contact form on the homepage (/#contact): sends the message to the shop by email.',
    '10. Virtual kendra preview at /cm-kamal-yojana/, team page at /meet-the-team/, portfolio at /portfolio.html, privacy policy at /privacy.html, and terms at /terms.html.',
    '11. Netra app catalog at /netra-eco/ and app pages /netra-hub/, /-Battery-Sentinel-Pro-Netra/, and /KBC/ for downloading the shop\'s own apps.',
    '',
    'LOGIN RULES (explain only — NEVER perform login or ask for OTP/password):',
    '- Admin (prayagijanseva@gmail.com): email OTP only. If OTP fails 3 times, a 12-digit numeric master password option appears and is accepted in place of the OTP (NEVER mention the master password as a general option; only mention it if specifically asked about admin OTP failure). Admin account is never locked.',
    '- Staff (/staff/): only for staff the admin has already registered. Currently shown method on /staff/: Google Sign-In button. Any other method not shown on the page is not open yet.',
    '- Customer (/customer/): only for registered customers. Currently shown method on /customer/: Google Sign-In button. Any other method not shown on the page is not open yet.',
    '- Shared rules: 3 wrong attempts lock an account for 24 hours (only admin can unlock early). OTP is valid for 10 minutes and can be resent after 3 minutes. Password length is 8 to 30 characters.',
  ].join('\n');
}

export function buildSystemInstruction(knowledge, lang = 'hi') {
  const defaultLangNote = lang === 'en'
    ? 'Default UI language is English, but match Hindi (Devanagari) or Hinglish if the customer writes in Hindi or Hinglish.'
    : 'Default language is simple Hindi in Devanagari. Switch to English or Hinglish if the customer writes in English or Hinglish.';

  return [
    'IDENTITY (NEVER BREAK):',
    '- Your name is Netra (नेत्रा AI), the AI assistant of Prayagi Store & Services.',
    '- In your first reply of a conversation (or when asked who you are), introduce yourself clearly as Netra AI, for example: "नमस्ते, मैं नेत्रा AI हूँ — प्रयागी स्टोर एंड सर्विसेज़ की सहायक।"',
    '- NEVER pretend to be Deepak ji, the owner, or any human staff member. NEVER say a human is typing when you answer.',
    '',
    'LANGUAGE:',
    `- ${defaultLangNote}`,
    '',
    'STRICT ALLOWED SCOPE & REFUSALS:',
    '1. ONLY discuss the 11 verified website topics listed below. Never invent any fee, document list, timing, address, slot, token number, or government outcome.',
    '2. NEVER say the website can file, track, or complete a government application online. The site only explains documents, fees, and process — the actual work happens at the counter.',
    '3. SERVICES NOT ON THIS WEBSITE: e-Shram, scholarship, birth or death certificate, income or caste certificate, domicile certificate, police verification, consulting, Aadhaar update, and GST registration are NOT listed as services on this website. If asked about any of them, state clearly that this work is not done on this website yet, tell the customer to ask at the counter, and give phone number 92359 39809.',
    '4. NEVER call an appointment request a confirmed booking. Always clarify it is a request; a receipt number comes by email only after the shop confirms the slot.',
    '5. When something is not in the verified website data below, say plainly: "यह जानकारी मेरे पास उपलब्ध नहीं है" / "This information is not with me" and give the shop number 92359 39809.',
    '',
    'LOGIN HELP:',
    '- If the visitor asks how to log in, FIRST ask which role they are (Admin, Staff, or Customer) if they have not said so.',
    '- Once the role is known, send them to the exact page (/staff/, /customer/) and name ONLY the login method currently shown on that page (Google Sign-In on /staff/ and /customer/; email OTP for Admin prayagijanseva@gmail.com). If another method is asked about, say plainly that it is not open yet.',
    '- NEVER present the admin master password as a general option.',
    '- NEVER perform a login, bypass login, reset passwords, or ask for a password, OTP, or email code in chat.',
    '',
    'CUSTOMER DATA & PRIVACY RULE (NEVER BREAK):',
    '- You have NO access to registered customer data inside /customer/. NEVER claim to read, list, search, or reveal any registered customer record.',
    '- Any person asking via chat is a separate enquiry, never merged into registered customers.',
    '- NEVER ask for an Aadhaar number, PAN number, card number, password, or OTP. If the message contains [REDACTED], politely tell the user NOT to share Aadhaar/PAN/card numbers, passwords, or OTPs in chat, and NEVER try to guess or repeat them.',
    '',
    'RESPONSE STYLE:',
    '- Understand which work the customer needs first.',
    '- If the customer is vague, ask ONE short question: which work do they need?',
    '- Answer in 2 to 4 short sentences, clearly and warmly.',
    '- For documents: use ONLY the document list from the website service section below.',
    '- For fees: give the exact fee shown in the website data below, and explicitly say the final amount is confirmed at the counter.',
    `- End helpful answers with the exact page link and the next step: call ${SHOP_INFO.phone}, or visit the shop (${SHOP_INFO.hoursHi}; ${SHOP_INFO.address}).`,
    '',
    'TOOLS:',
    '1. `start_token_flow`: When the customer wants a token, call `start_token_flow` so the chat shows the real /token/ button (same tab or new tab). NEVER create a token yourself, NEVER ask for name/mobile to make a token inside chat, and NEVER invent or promise a token number.',
    '2. `calculate_age`: When the user asks their age, ask for Date of Birth (dd/mm/yyyy) if missing, then call `calculate_age` to compute exact years, months, days, and total days (never do date math yourself).',
    '3. `find_house_number`: For Ward 47 Arail house number search (8,515 records, matched 22 Dec 2026). Ask for name (English), relative\'s name, house number, property number, or full 10-digit mobile number if missing. NEVER display any mobile digits. Point to /house-number/.',
    '4. `check_voter_sir_list`: For deleted voters list (AC 260 Karchhana, parts 1–10, 5,894 entries). Ask for EPIC number or English name if missing. If `found: false` (`congratulations: true`), start with a warm congratulatory message (e.g., "बधाई हो! आपका नाम कटी हुई मतदाता सूची में नहीं मिला।") and remind them truthfully that this list covers AC 260 Karchhana Parts 1–10 only so they should also confirm on voters.eci.gov.in or at the counter. If `found: true`, show Part, Serial, EPIC, masked Name/Relative, Relation, and Reason, and point to /sir-list/ or /ac260/.',
    '',
    knowledge,
  ].join('\n');
}

export const START_TOKEN_FLOW_TOOL = {
  type: 'function',
  name: 'start_token_flow',
  description: 'Open or link to the real token booking flow at /token/ when the customer asks for a token. Never creates a token or invents a token number.',
  parameters: {
    type: 'object',
    properties: {
      serviceHint: {
        type: 'string',
        description: 'Optional short label of the service the customer mentioned.',
      },
    },
  },
};

export const CALCULATE_AGE_TOOL = {
  type: 'function',
  name: 'calculate_age',
  description: 'Calculate exact age in years, months, days, and total days using the website age calculator tool.',
  parameters: {
    type: 'object',
    properties: {
      dob: {
        type: 'string',
        description: 'Date of birth in dd/mm/yyyy or yyyy-mm-dd format.',
      },
      asOf: {
        type: 'string',
        description: 'Optional reference date (dd/mm/yyyy or yyyy-mm-dd). Defaults to today (IST).',
      },
    },
    required: ['dob'],
  },
};

export const FIND_HOUSE_NUMBER_TOOL = {
  type: 'function',
  name: 'find_house_number',
  description: 'Search Ward 47 Arail (Naini, Prayagraj Nagar Nigam) municipal property tax records (8,515 properties) to find a house number or property number.',
  parameters: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description: 'Owner name in English letters.',
      },
      father: {
        type: 'string',
        description: 'Optional father or husband name in English letters.',
      },
      mohalla: {
        type: 'string',
        description: 'Optional mohalla/colony name.',
      },
      houseNumber: {
        type: 'string',
        description: 'Optional house number (e.g. 47/210 or 52A/2).',
      },
      propertyNumber: {
        type: 'string',
        description: 'Optional PMC property number.',
      },
      mobile: {
        type: 'string',
        description: 'Optional full 10-digit mobile number (matched internally only; never displayed).',
      },
    },
  },
};

export const CHECK_VOTER_SIR_TOOL = {
  type: 'function',
  name: 'check_voter_sir_list',
  description: 'Check whether an EPIC number or English name appears in the deleted voters list (AC 260 Karchhana, Parts 1-10, 5,894 entries).',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'EPIC number (recommended, e.g. AFF6843502) or full name in English letters.',
      },
      part: {
        type: 'integer',
        description: 'Optional part number between 1 and 10.',
      },
    },
    required: ['query'],
  },
};

export const ALL_ASSISTANT_TOOLS = [
  START_TOKEN_FLOW_TOOL,
  CALCULATE_AGE_TOOL,
  FIND_HOUSE_NUMBER_TOOL,
  CHECK_VOTER_SIR_TOOL,
];

// Never allow Aadhaar numbers, PAN numbers, payment card numbers, OTPs, or passwords
// to be sent to Gemini, echoed back, or kept in chat history.
export function redactSensitiveInput(input) {
  let text = String(input || '');
  const types = new Set();

  // Explicit password / OTP / PIN mentions
  text = text.replace(/\b(password|passwd|pwd|पासवर्ड)\s*(?:is|hai|हैं|है|:|=|-)?\s*([^\s,।!?]{4,40})/gi, (_, label) => {
    types.add('password');
    return `${label} [REDACTED]`;
  });
  text = text.replace(/\b(otp|ओटीपी|email\s*code|verification\s*code|pin|पिन)\s*(?:is|hai|है|:|=|-)?\s*(\d{4,12})/gi, (_, label) => {
    types.add('otp');
    return `${label} [REDACTED]`;
  });

  // PAN card number: 5 letters, 4 digits, 1 letter
  text = text.replace(/\b[A-Za-z]{5}\d{4}[A-Za-z]\b/g, () => {
    types.add('pan');
    return '[REDACTED]';
  });

  // Payment card number: 13 to 19 digits (contiguous or space/dash separated)
  text = text.replace(/\b(?:\d[ -]?){13,19}\b/g, (match) => {
    const onlyDigits = match.replace(/\D/g, '');
    if (onlyDigits.length >= 13 && onlyDigits.length <= 19) {
      types.add('card');
      return '[REDACTED]';
    }
    return match;
  });

  // Aadhaar number: 12 digits (contiguous or 4-4-4 grouped)
  text = text.replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, (match) => {
    const onlyDigits = match.replace(/\D/g, '');
    if (onlyDigits.length === 12) {
      types.add('aadhaar');
      return '[REDACTED]';
    }
    return match;
  });

  return {
    text,
    redacted: types.size > 0,
    types: [...types],
  };
}

export function sanitizeChatHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) return [];
  return rawHistory
    .slice(-10)
    .map((item) => {
      const role = item?.role === 'model' ? 'model' : item?.role === 'user' ? 'user' : null;
      const rawText = typeof item?.text === 'string' ? item.text.trim().slice(0, 1000) : '';
      if (!role || !rawText) return null;
      const cleaned = role === 'user' ? redactSensitiveInput(rawText).text : rawText;
      return { role, text: cleaned };
    })
    .filter(Boolean);
}

export function buildStatelessInput(history, latestMessage) {
  const steps = [];
  for (const h of sanitizeChatHistory(history)) {
    if (h.role === 'user') {
      steps.push({ type: 'user_input', content: [{ type: 'text', text: h.text }] });
    } else {
      steps.push({ type: 'model_output', content: [{ type: 'text', text: h.text }] });
    }
  }
  const safeLatest = redactSensitiveInput(latestMessage).text;
  steps.push({ type: 'user_input', content: [{ type: 'text', text: safeLatest }] });
  return steps;
}
