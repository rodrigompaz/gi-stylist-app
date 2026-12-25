// Lo común a las funciones de Vercel. El guion bajo evita que se publique como función.
import { firebaseConfig } from "../firebase-config.js";

const MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash";

export const clip = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

export async function isSignedIn(header) {
  const idToken = /^Bearer (.+)$/.exec(header ?? "")?.[1];
  if (!idToken) return false;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  return r.ok;
}

// Gemini responde a veces 500 o 503 por saturación y se recupera en segundos.
const WAITS = [1500, 4000, 8000];

export async function askGemini({ system, parts, schema, ...extra }) {
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts }],
    generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema, thinkingConfig: { thinkingLevel: "low" } },
    ...extra,
  });
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      body,
    });
    if (![500, 503].includes(r.status) || attempt === WAITS.length) return r;
    console.warn("Gemini", r.status, "intento", attempt + 1);
    await new Promise((resolve) => setTimeout(resolve, WAITS[attempt]));
  }
}

export async function readGemini(r) {
  const candidate = (await r.json()).candidates?.[0];
  const text = (candidate?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
  return { data: JSON.parse(text), candidate };
}
