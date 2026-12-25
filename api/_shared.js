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

export const askGemini = ({ system, parts, schema, ...extra }) =>
  fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts }],
      generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema, thinkingConfig: { thinkingLevel: "low" } },
      ...extra,
    }),
  });

export async function readGemini(r) {
  const candidate = (await r.json()).candidates?.[0];
  const text = (candidate?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
  return { data: JSON.parse(text), candidate };
}
