"use server"

import { generateText } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createPerplexity } from "@ai-sdk/perplexity";

interface Item {
    name: string
    category: string
    borrower: string
    expectedReturn: string
    description: string
}


const perplexity = createPerplexity({
    apiKey: process.env.NEXT_PUBLIC_PERPLEXITY_API_KEY!,
});


export async function analyzeItem(newItem: Item) {

    const { text } = await generateText({
        // model: openai("gpt-4o-mini"),
        model: perplexity('sonar-pro'),
        prompt: `Analyze this borrowing scenario and provide a risk score (0-100) and predicted return date:

      Item: ${newItem.name}
      Category: ${newItem.category}
      Borrower: ${newItem.borrower}
      Expected Return: ${newItem.expectedReturn}
      Description: ${newItem.description}

      Respond in JSON format: {"riskScore": number, "predictedReturn": "YYYY-MM-DD", "insights": "brief explanation"}
    `,
    });

    return text;

}