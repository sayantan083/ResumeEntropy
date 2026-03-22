// Utils for AI generation

// Strip conversational wrapper text the AI sometimes adds around the document
function cleanAIResponse(text) {
  if (!text) return text;
  // Remove opening fenced code block (```markdown, ```text, ``` etc.)
  text = text.replace(/^```[\w]*\n?/m, "").replace(/```\s*$/m, "");
  // Remove a leading line like "Here is..." / "Here's..." / "Below is..."
  text = text.replace(/^(here[' ]*s|here is|below is|i(?:'ve| have) rewritten|the following is)[^\n]*\n+/i, "");
  // Remove trailing block starting with "Key optimizations", "Note:", "Changes made" etc.
  text = text.replace(/\n+(key optimizations?|key changes?|changes? made|note:|notes:|i made|what i changed|summary of changes?)[\s\S]*$/i, "");
  return text.trim();
}

async function generateWithAI(
  type,
  jobDescription,
  userResume,
  provider,
  config
) {
  const systemPrompt =
    "You are an expert career coach and professional resume writer. You help candidates tailor their applications to specific job descriptions to maximize their chances of getting hired. CRITICAL RULE: Output ONLY the requested document with no preamble, no explanation, no markdown code fences, and no commentary. Start immediately with the document content.";

  let userPrompt = "";

  if (type === "resume") {
    userPrompt = `
TASK: Rewrite the candidate's resume to target the specific job description below.

STRICT OUTPUT RULES:
- Output ONLY the resume. Do NOT add any introduction, explanation, or summary before or after it.
- Do NOT start with sentences like "Here is..." or "I've rewritten...".
- Do NOT add a "Key optimizations" or "Changes made" section at the end.
- Use - (hyphen) for ALL bullet points. Do NOT use unicode bullets or other special symbols.
- Use ## for section headers (e.g. ## EXPERIENCE), ### for job title lines, # for the candidate name only.

CONTENT GUIDELINES:
1. PROFESSIONAL SUMMARY (MANDATORY): Always write a 3-4 sentence custom Summary section immediately after the candidate's name/contact info.
   - Sentence 1: Who the candidate is + years of experience + core domain.
   - Sentence 2: 1-2 specific strengths that directly match the job's key requirements.
   - Sentence 3: A brief nod to the company's mission/product/industry showing genuine fit.
   - Keep it under 80 words. Use first-person implied (no "I"). Mirror the exact language and tone of the job description.
2. ATS OPTIMIZATION: Use standard section headers (## Summary, ## Experience, ## Skills, ## Education). Use keywords from the JD naturally throughout.
3. IMPACT: Focus on achievements and metrics in experience bullets.
4. RELEVANCE: Highlight experience matching the job requirements. Remove irrelevant details.

CANDIDATE RESUME:
${userResume}

JOB DESCRIPTION:
${jobDescription}
    `;
  } else if (type === "cover-letter") {
    userPrompt = `
TASK: Write a compelling cover letter for this job application.

STRICT OUTPUT RULES:
- Output ONLY the cover letter. Do NOT add any introduction, explanation, or summary before or after it.
- Do NOT start with "Here is..." or end with "Key changes:" etc.
- Use - (hyphen) for any bullet points. Do NOT use unicode bullets.

CONTENT GUIDELINES:
1. HOOK: Start with a strong opening that shows enthusiasm and understanding of the company.
2. ALIGNMENT: Connect the candidate's specific experiences to the job's key challenges.
3. CULTURE FIT: Professional yet engaging tone matching the company culture.
4. FORMAT: Standard cover letter format.

CANDIDATE RESUME:
${userResume}

JOB DESCRIPTION:
${jobDescription}
    `;
  } else if (type === "email") {
    userPrompt = `
TASK: Write a short, punchy outreach email to a recruiter or hiring manager.

STRICT OUTPUT RULES:
- Output ONLY the email (subject line options + body). No preamble or postamble.
- Do NOT start with "Here is..." or add commentary after the email.
- Use - (hyphen) for any bullet points. Do NOT use unicode bullets.

CONTENT GUIDELINES:
1. STRATEGY: Analyze if the candidate is a "Direct Fit" (perfect match) or "Pivot" (transferable skills).
   - Direct Fit: "I have done exactly what you need X times."
   - Pivot: "My background in X gives me a unique perspective on Y."
2. SUBJECT LINE: Create 3 options for catchy subject lines.
3. BODY: Keep it under 150 words. Clear value proposition. Call to action.

CANDIDATE RESUME:
${userResume}

JOB DESCRIPTION:
${jobDescription}
    `;
  }

  // Dispatch to appropriate provider
  let result;
  if (provider === "lmstudio") {
    result = await callLMStudioAPI(systemPrompt, userPrompt, config);
  } else if (provider === "gemini") {
    result = await callGeminiAPI(systemPrompt, userPrompt, config);
  } else if (provider === "openrouter") {
    result = await callOpenRouterAPI(systemPrompt, userPrompt, config);
  } else {
    result = await callOpenAIAPI(systemPrompt, userPrompt, config);
  }
  return cleanAIResponse(result);
}

async function callOpenAIAPI(systemPrompt, userPrompt, config) {
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || "OpenAI API Error");
    }

    const data = await response.json();
    return data.choices[0].message.content;
  } catch (error) {
    console.error("OpenAI Error:", error);
    throw error;
  }
}

async function callOpenRouterAPI(systemPrompt, userPrompt, config) {
  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${config.apiKey}`,
        "HTTP-Referer": "https://github.com/ResumeEntropy",
        "X-Title": "ResumeEntropy",
      },
      body: JSON.stringify({
        model: config.openrouterModel,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.7,
        max_tokens: 4096,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || "OpenRouter API Error");
    }

    const data = await response.json();
    return data.choices[0].message.content;
  } catch (error) {
    console.error("OpenRouter Error:", error);
    throw error;
  }
}

async function callGeminiAPI(systemPrompt, userPrompt, config) {
  try {
    // Using gemini-2.0-flash as confirmed available by user logs
    const model = "gemini-2.0-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${config.apiKey}`;

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: systemPrompt + "\n\n" + userPrompt }],
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error?.message || "Gemini API Error");
    }

    const data = await response.json();
    return data.candidates[0].content.parts[0].text;
  } catch (error) {
    console.error("Gemini Error:", error);
    throw error;
  }
}

async function callLMStudioAPI(systemPrompt, userPrompt, config) {
  try {
    // Build headers - only include Authorization if API key is provided (optional for local LLM)
    const headers = { "Content-Type": "application/json" };
    if (config.apiKey && config.apiKey.trim()) {
      headers["Authorization"] = `Bearer ${config.apiKey}`;
    }

    const response = await fetch(`${config.lmstudioUrl}/v1/chat/completions`, {
      method: "POST",
      headers: headers,
      body: JSON.stringify({
        model: config.lmstudioModel,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.7,
        stream: false,
      }),
    });

    if (!response.ok) {
      console.error(
        "LM Studio Error Status:",
        response.status,
        response.statusText
      );
      let errText = "";
      try {
        errText = await response.text();
      } catch (parseError) {
        // If we can't parse the error, continue with empty errText
      }

      // Check if it's an API key error
      if (errText.includes("API key") || errText.includes("api-keys")) {
        throw new Error(
          "LM Studio is configured to require an API key. Please disable API key requirement in LM Studio settings, or configure LM Studio to allow requests without authentication."
        );
      }

      throw new Error(
        `LM Studio API Error: ${response.status} ${response.statusText}${
          errText ? " - " + errText : ""
        }`
      );
    }

    const data = await response.json();
    return data.choices[0].message.content;
  } catch (error) {
    console.error("LM Studio Error:", error);
    // If it's already a formatted error, re-throw it
    if (error.message && error.message.includes("LM Studio")) {
      throw error;
    }
    throw new Error("Failed to connect to LM Studio. Is it running?");
  }
}
