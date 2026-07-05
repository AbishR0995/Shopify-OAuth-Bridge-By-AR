import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const { shop, client_id, client_secret, code } = await request.json();

    if (!shop || !client_id || !client_secret || !code) {
      return NextResponse.json(
        { error: "Missing required fields: shop, client_id, client_secret, or code." },
        { status: 400 }
      );
    }

    // Clean the shop name
    let cleanShop = shop.replace(/^(https?:\/\/)?/, "").replace(/\/$/, "");
    if (!cleanShop.includes(".")) {
      cleanShop = `${cleanShop}.myshopify.com`;
    }

    const tokenUrl = `https://${cleanShop}/admin/oauth/access_token`;

    const response = await fetch(tokenUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify({
        client_id,
        client_secret,
        code,
      }),
    });

    const data = await response.json();

    return NextResponse.json(data, { status: response.status });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to exchange access token." },
      { status: 500 }
    );
  }
}
