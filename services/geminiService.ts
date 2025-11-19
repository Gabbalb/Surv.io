import { GoogleGenAI } from "@google/genai";

let aiClient: GoogleGenAI | null = null;

if (process.env.API_KEY) {
  aiClient = new GoogleGenAI({ apiKey: process.env.API_KEY });
}

export const generateBotTaunt = async (trigger: 'kill' | 'death' | 'win', victimName?: string): Promise<string> => {
  if (!aiClient) return getDefaultTaunt(trigger);

  try {
    const prompt = `
      You are a competitive gamer bot in a 2D battle royale game.
      Generate a short, funny, trash-talking message (under 10 words).
      Context: ${trigger === 'kill' ? `You just eliminated ${victimName || 'someone'}.` : 
                trigger === 'death' ? `You just got eliminated by ${victimName || 'someone'}.` : 
                'You just won the match!'}
      Keep it clean but sassy. No emojis.
    `;

    const response = await aiClient.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    return response.text.trim() || getDefaultTaunt(trigger);
  } catch (error) {
    console.error("Gemini API Error:", error);
    return getDefaultTaunt(trigger);
  }
};

const getDefaultTaunt = (trigger: string): string => {
  const taunts = {
    kill: ["Sit down.", "Ez.", "Lag?", "Too slow.", "Back to lobby."],
    death: ["Hacks!", "Lag!", "My mouse broke.", "Unlucky.", "Nice shot."],
    win: ["GG EZ.", "Winner winner.", "Too easy.", "Bot lobby."]
  };
  const list = taunts[trigger as keyof typeof taunts] || taunts.kill;
  return list[Math.floor(Math.random() * list.length)];
};