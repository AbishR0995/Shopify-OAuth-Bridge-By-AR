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

    // 1. Exchange code for access token
    const tokenUrl = `https://${cleanShop}/admin/oauth/access_token`;
    const tokenRes = await fetch(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ client_id, client_secret, code }),
    });

    const tokenData = await tokenRes.json();

    if (!tokenRes.ok || !tokenData.access_token) {
      return NextResponse.json(tokenData, { status: tokenRes.status });
    }

    // 2. Compute expiry info from expires_in (if present)
    let expiryInfo: Record<string, string | number> = {};
    if (tokenData.expires_in) {
      const expiresAt = new Date(Date.now() + tokenData.expires_in * 1000);
      expiryInfo = {
        expires_in_seconds: tokenData.expires_in,
        expires_at: expiresAt.toISOString(),
        expires_at_readable: expiresAt.toLocaleString("en-US", {
          dateStyle: "medium",
          timeStyle: "short",
        }),
      };
    } else {
      expiryInfo = { expires_in_seconds: "Never (non-expiring token)" };
    }

    // 3. Fetch store details using the new access token
    let storeInfo: Record<string, any> = {};
    try {
      const shopRes = await fetch(`https://${cleanShop}/admin/api/2024-01/shop.json`, {
        headers: {
          "X-Shopify-Access-Token": tokenData.access_token,
          "Content-Type": "application/json",
        },
      });
      if (shopRes.ok) {
        const shopData = await shopRes.json();
        const s = shopData.shop || {};
        storeInfo = {
          name: s.name,
          email: s.email,
          owner_name: s.shop_owner,
          phone: s.phone || null,
          address1: s.address1 || null,
          address2: s.address2 || null,
          city: s.city || null,
          province: s.province || null,
          country_name: s.country_name || null,
          zip: s.zip || null,
          currency: s.currency,
          plan_name: s.plan_name,
          domain: s.domain,
          myshopify_domain: s.myshopify_domain,
          timezone: s.iana_timezone || s.timezone,
        };
      }
    } catch {
      // Store info is best-effort — don't fail the whole request
    }

    // 4. Build enriched response
    const enriched = {
      ...tokenData,
      expiry_info: expiryInfo,
      store_info: Object.keys(storeInfo).length ? storeInfo : undefined,
    };

    return NextResponse.json(enriched, { status: 200 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to exchange access token." },
      { status: 500 }
    );
  }
}

