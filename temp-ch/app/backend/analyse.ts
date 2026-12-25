"use server";

import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

export async function askGemini(prompt: string) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.1-flash-lite",
      contents: prompt,
    });

    return { ok: true, text: response.text ?? "" };
  } catch (error) {
  console.error("Gemini API Fehler:", error);
  return { ok: false, text: "", error: error };
}
}