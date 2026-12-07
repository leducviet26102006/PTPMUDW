import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY
});

export const GeminiAI = async (req, res) => {
    try {
        const { question } = req.body;

        if (!question?.trim()) {
            return res.status(400).json({
                success: false,
                message: "Vui lòng nhập câu hỏi"
            });
        }

        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: question
        });

        return res.status(200).json({
            success: true,
            data: {
                answer: response.text
            }
        });

    } catch (error) {
        console.error("Gemini Error:", error);

        return res.status(500).json({
            success: false,
            message: "Không thể kết nối Gemini"
        });
    }
};