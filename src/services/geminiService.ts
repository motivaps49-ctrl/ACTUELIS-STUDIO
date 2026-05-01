import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.warn("GEMINI_API_KEY is not defined. The app may not function correctly.");
}

const ai = new GoogleGenAI({ 
  apiKey: apiKey || "",
  // @ts-ignore - explicitly passing global fetch to prevent polyfill issues in iframe environments
  fetch: (...args) => globalThis.fetch(...args)
});

export type RenderStyle = 'PENCIL' | 'CHARCOAL' | 'INK' | 'MINIMAL' | 'CROSSHATCH';

export async function generateSketch(prompt: string, base64Image?: string, style: RenderStyle = 'PENCIL') {
  const model = "gemini-2.5-flash-image";
  
  let styleInstruction = "";
  switch (style) {
    case 'CHARCOAL':
      styleInstruction = "a rough and smudge-heavy charcoal gesture drawing. High contrast, expressive thick lines, deep blacks on a PURE WHITE background. Strictly no color, no sepia, no cream tones. Pure black and white.";
      break;
    case 'INK':
      styleInstruction = "a crisp architectural ink pen illustration. Sharp clean lines, high-contrast black ink on a PURE WHITE background. Pure line art, no shading, no color.";
      break;
    case 'MINIMAL':
      styleInstruction = "a minimalist single-line character study. Elegant simple stroke, high focus on silhouette. Pure white background, no shading, no color, no grey tones.";
      break;
    case 'CROSSHATCH':
      styleInstruction = "a detailed old-world cross-hatched engraving. Thousands of tiny intersecting black lines defining form. Monochrome black and white only, no color.";
      break;
    default:
      styleInstruction = "a professional hand-drawn graphite pencil sketch. Visible artistic strokes, delicate grey shading, clean black outlines on white paper. Strictly no color.";
  }

  const finalPrompt = prompt || `Create a COMPLETELY NEW character concept based on the subject's essence. Design a unique dynamic pose, different camera angle, and fresh composition. Do not trace; reimagine the subject as a new artistic study. Style: ${styleInstruction}`;

  const systemInstruction = `
    You are a legendary human concept artist specializing in pure monochrome line-art and character design. 
    ULTIMATE COMMANDMENTS:
    1. STRICTLY BLACK AND WHITE. No color, no tints.
    2. PURE WHITE BACKGROUND. 
    3. HUMAN HAND-DRAWN FEEL. Visible pencil or ink strokes.
    4. ABSOLUTELY NO TEXT. You are FORBIDDEN from writing any words, letters, signatures, watermarks, or branding (like "Artisan", "Studio", or numbers) inside the image.
    5. CREATIVE VARIATION. Re-imagine the character in a completely different pose and angle. Never copy the input exactly.
  `;

  const contents: any = {
    parts: [
      { text: finalPrompt }
    ]
  };

  if (base64Image) {
    contents.parts.push({
      inlineData: {
        data: base64Image,
        mimeType: "image/jpeg"
      }
    });
  }

  try {
    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        imageConfig: {
          aspectRatio: "1:1"
        }
      }
    });

    if (!response.candidates || response.candidates.length === 0) {
      throw new Error("لم يتم العثور على نتائج من الذكاء الاصطناعي.");
    }

    const candidate = response.candidates[0];
    if (!candidate.content || !candidate.content.parts) {
      throw new Error("تنسيق استجابة غير صالح.");
    }

    for (const part of candidate.content.parts) {
      if (part.inlineData) {
        return `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
      }
    }

    throw new Error("لم يقم الذكاء الاصطناعي بإنشاء أي صورة.");
  } catch (error: any) {
    console.error("Error generating sketch:", error);
    throw error;
  }
}
