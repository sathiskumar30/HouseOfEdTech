import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    // 1️⃣ Get the uploaded file
    const data = await req.formData();
    const file = data.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    // 2️⃣ Upload to ImgBB
    const formData = new FormData();
    formData.append("image", file);

    const imgbbRes = await fetch(`https://api.imgbb.com/1/upload?key=${process.env.IMGBB_API_KEY}`, {
      method: "POST",
      body: formData,
    });

    const imgbbJson = await imgbbRes.json();

    if (!imgbbJson.data || !imgbbJson.data.url) {
      return NextResponse.json({ error: "ImgBB upload failed" }, { status: 500 });
    }

    const imageUrl = imgbbJson.data.url;

    // 3️⃣ Send image to Perplexity AI for analysis
    if (!process.env.PERPLEXITY_API_KEY) {
      return NextResponse.json({ error: "Perplexity API key missing" }, { status: 500 });
    }

    const aiRes = await fetch("https://api.perplexity.ai/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.PERPLEXITY_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "sonar-pro", // ✅ Use valid model
        messages: [
          { role: "user", content: `Analyze this image: ${imageUrl}` }
        ],
      }),
    });

    const aiJson = await aiRes.json();

    // 4️⃣ Return both image URL and AI analysis
    return NextResponse.json({
      url: imageUrl,
      aiAnalysis: aiJson,
    });

  } catch (err) {
    console.error("Upload + AI analysis failed:", err);
    return NextResponse.json({ error: "Upload or AI analysis failed" }, { status: 500 });
  }
}
