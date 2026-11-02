"use client";

import React, { useState, useEffect } from "react";

type ActiveField = "shop" | "clientId" | "scope" | "clientSecret" | null;

export default function Home() {
  // Connection states
  const [shop, setShop] = useState("");
  const [clientId, setClientId] = useState("");
  const [scope, setScope] = useState("read_products, write_products");

  // OAuth code state (detected from redirect)
  const [code, setCode] = useState("");

  // Access token exchange states
  const [clientSecret, setClientSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [tokenResponse, setTokenResponse] = useState<any>(null);

  // Common states
  const [activeField, setActiveField] = useState<ActiveField>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [generatedUrl, setGeneratedUrl] = useState("");
  const [siteOrigin, setSiteOrigin] = useState("");

  // 1. Initial Load: Retrieve stored Client ID and Shop, and detect redirect code from URL
  useEffect(() => {
    setSiteOrigin(window.location.origin);
    // Load from local storage
    const storedClientId = localStorage.getItem("shopify_client_id");
    const storedShop = localStorage.getItem("shopify_shop");
    const storedScope = localStorage.getItem("shopify_scope");

    if (storedClientId) setClientId(storedClientId);
    if (storedShop) setShop(storedShop);
    if (storedScope) setScope(storedScope);

    // Detect OAuth code from URL parameters
    const urlParams = new URLSearchParams(window.location.search);
    const authCode = urlParams.get("code");
    const shopParam = urlParams.get("shop");

    if (authCode) {
      setCode(authCode);
      if (shopParam) {
        setShop(shopParam);
        localStorage.setItem("shopify_shop", shopParam);
      }
    }
  }, []);

  // 2. Auto-generate preview URL on input changes
  useEffect(() => {
    if (shop && clientId) {
      // Clean shop URL
      let cleanShop = shop.replace(/^(https?:\/\/)?/, "").replace(/\/$/, "");
      if (cleanShop && !cleanShop.includes(".")) {
        cleanShop = `${cleanShop}.myshopify.com`;
      }

      const baseUrl = `https://${cleanShop}/admin/oauth/authorize`;
      const redirectUriInternal = typeof window !== "undefined" ? window.location.origin : "";

      const params = new URLSearchParams({
        client_id: clientId,
        scope: scope.replace(/\s+/g, ""), // strip whitespaces
        redirect_uri: redirectUriInternal,
        state: "nonce123456" // placeholder state for preview
      });
      setGeneratedUrl(`${baseUrl}?${params.toString()}`);
    } else {
      setGeneratedUrl("");
    }
  }, [shop, clientId, scope]);

  // 3. Reset/Start Over: clears URL parameters and resets auth state
  const handleStartOver = () => {
    setCode("");
    setClientSecret("");
    setTokenResponse(null);
    setError(null);
    setLoading(false);

    // Clear URL search params
    if (typeof window !== "undefined") {
      const newUrl = window.location.protocol + "//" + window.location.host + window.location.pathname;
      window.history.replaceState({ path: newUrl }, "", newUrl);
    }
  };

  // 4. Submit Connect Form: Redirects to Shopify
  const handleConnectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!shop) {
      setError("Please enter your Shopify Shop URL.");
      return;
    }
    if (!clientId) {
      setError("Please enter your Client ID.");
      return;
    }
    if (!scope) {
      setError("Please enter at least one scope.");
      return;
    }

    setLoading(true);

    // Save Client ID and Scope to localStorage
    localStorage.setItem("shopify_client_id", clientId);
    localStorage.setItem("shopify_scope", scope);

    // Clean shop URL
    let cleanShop = shop.replace(/^(https?:\/\/)?/, "").replace(/\/$/, "");
    if (!cleanShop.includes(".")) {
      cleanShop = `${cleanShop}.myshopify.com`;
    }
    localStorage.setItem("shopify_shop", cleanShop);

    // Construct OAuth URL
    try {
      const authorizeUrl = new URL(`https://${cleanShop}/admin/oauth/authorize`);
      authorizeUrl.searchParams.append("client_id", clientId);
      authorizeUrl.searchParams.append("scope", scope.replace(/\s+/g, ""));

      // Use internal redirect URI pointing back to this origin
      const redirectUriInternal = typeof window !== "undefined" ? window.location.origin : "";
      authorizeUrl.searchParams.append("redirect_uri", redirectUriInternal);

      // Generate a random state
      const randomState = Math.random().toString(36).substring(2, 15);
      authorizeUrl.searchParams.append("state", randomState);

      // Redirect to Shopify
      window.location.href = authorizeUrl.toString();
    } catch (err) {
      setError("Invalid Shopify Store URL or formatting error.");
      setLoading(false);
    }
  };

  // 5. Submit Token Form: Exchanges code for token using our server-side API
  const handleTokenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setTokenResponse(null);

    if (!clientSecret) {
      setError("Please enter your Client Secret.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          shop,
          client_id: clientId,
          client_secret: clientSecret,
          code,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to exchange access token.");
      }

      setTokenResponse(data);
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred during token exchange.");
    } finally {
      setLoading(false);
    }
  };

  // 6. Download response data as JSON file
  const downloadJson = () => {
    if (!tokenResponse) return;
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(tokenResponse, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `shopify_credentials_${shop.replace(/[^a-zA-Z0-9]/g, "_")}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-zinc-950 text-zinc-100 font-sans antialiased">
      {/* Left Panel: Instructions */}
      <div className="w-full lg:w-5/12 bg-zinc-900 border-b lg:border-b-0 lg:border-r border-zinc-800 p-8 lg:p-12 flex flex-col justify-between relative overflow-hidden">
        {/* Decorative gradient blur background */}
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-violet-600/10 rounded-full blur-3xl pointer-events-none" />

        <div className="z-10 flex flex-col gap-8">
          {/* Title Header */}
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/50 border border-emerald-800/50 text-emerald-400 text-xs font-semibold uppercase tracking-wider mb-4">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
              Shopify OAuth Setup
            </div>
            <h1 className="text-3xl lg:text-4xl font-extrabold tracking-tight text-white bg-clip-text bg-gradient-to-r from-white to-zinc-400">
              Shopify Integration Gate
            </h1>
            <p className="text-zinc-400 mt-2 text-sm leading-relaxed">
              Configure secure OAuth handshake between your app and Shopify to fetch access tokens and API scopes.
            </p>
          </div>

          {/* Stepper Steps */}
          <div className="flex flex-col gap-5">
            {/* Step 1 */}
            <div
              onClick={() => {
                if (!code) {
                  const input = document.getElementById("shop-url-input");
                  input?.focus();
                }
              }}
              className={`group flex gap-4 p-4 rounded-xl border transition-all duration-300 ${!code ? "cursor-pointer" : "opacity-60"} ${activeField === "shop"
                ? "bg-emerald-950/20 border-emerald-500/50 shadow-[0_0_15px_rgba(16,185,129,0.05)]"
                : "bg-zinc-900/50 border-zinc-800 hover:border-zinc-700"
                }`}
            >
              <div className={`flex items-center justify-center w-8 h-8 rounded-lg text-sm font-bold border transition-colors ${activeField === "shop"
                ? "bg-emerald-500 border-emerald-500 text-black"
                : "bg-zinc-800 border-zinc-700 text-zinc-400 group-hover:border-zinc-600"
                }`}>
                1
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-white text-sm">Shopify Store URL &amp; App Setup</h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  Find your store's handle (e.g. <span className="text-emerald-400 font-mono">my-store.myshopify.com</span>) in your Shopify Admin under General settings or Domains.
                </p>
                <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
                  <span className="text-zinc-300 font-semibold">New app?</span> Create a new app in{" "}
                  <a href="https://dev.shopify.com" target="_blank" rel="noopener noreferrer" className="text-emerald-400 hover:text-emerald-300 transition-colors underline underline-offset-2">Shopify Dev Admin</a>{" "}
                  and set the <span className="text-zinc-300 font-semibold">Redirect URL</span> to{" "}
                  <span className="text-emerald-400 font-mono break-all">{siteOrigin ? siteOrigin + "/" : ""}</span>.
                </p>
                <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                  <span className="text-zinc-300 font-semibold">Existing app?</span> Go to your app → <span className="text-zinc-300">Versions</span> → create a <span className="text-zinc-300">New Version</span> and set the Redirect URL to{" "}
                  <span className="text-emerald-400 font-mono break-all">{siteOrigin ? siteOrigin + "/" : ""}</span>.
                </p>
              </div>
            </div>

            {/* Step 2 */}
            <div
              onClick={() => {
                if (!code) {
                  const input = document.getElementById("client-id-input");
                  input?.focus();
                }
              }}
              className={`group flex gap-4 p-4 rounded-xl border transition-all duration-300 ${!code ? "cursor-pointer" : "opacity-60"} ${activeField === "clientId"
                ? "bg-emerald-950/20 border-emerald-500/50 shadow-[0_0_15px_rgba(16,185,129,0.05)]"
                : "bg-zinc-900/50 border-zinc-800 hover:border-zinc-700"
                }`}
            >
              <div className={`flex items-center justify-center w-8 h-8 rounded-lg text-sm font-bold border transition-colors ${activeField === "clientId"
                ? "bg-emerald-500 border-emerald-500 text-black"
                : "bg-zinc-800 border-zinc-700 text-zinc-400 group-hover:border-zinc-600"
                }`}>
                2
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-white text-sm">Retrieve Client ID</h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  Go to <span className="font-semibold text-zinc-300">Dev Admin &rarr; Apps <a href="https://dev.shopify.com" target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="inline-block align-middle text-emerald-400 hover:text-emerald-300 transition-colors ml-1"><svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg></a></span> and copy the <span className="font-semibold text-zinc-300">Client ID</span> from your app settings. Configure the allowed redirect URI to match this origin.
                </p>
              </div>
            </div>

            {/* Step 3 */}
            <div
              onClick={() => {
                if (!code) {
                  const input = document.getElementById("scope-input");
                  input?.focus();
                }
              }}
              className={`group flex gap-4 p-4 rounded-xl border transition-all duration-300 ${!code ? "cursor-pointer" : "opacity-60"} ${activeField === "scope"
                ? "bg-emerald-950/20 border-emerald-500/50 shadow-[0_0_15px_rgba(16,185,129,0.05)]"
                : "bg-zinc-900/50 border-zinc-800 hover:border-zinc-700"
                }`}
            >
              <div className={`flex items-center justify-center w-8 h-8 rounded-lg text-sm font-bold border transition-colors ${activeField === "scope"
                ? "bg-emerald-500 border-emerald-500 text-black"
                : "bg-zinc-800 border-zinc-700 text-zinc-400 group-hover:border-zinc-600"
                }`}>
                3
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-white text-sm">Retrieve Access Scopes</h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                  If you didn't remember the defined scopes while creating the app, you can get it by creating new version under <span className="font-semibold text-zinc-300">Your App &rarr; Versions</span>. For example, <span className="text-emerald-400 font-mono">read_products, write_themes</span>.
                </p>
              </div>
            </div>

            {/* Step 4 (Conditional Access Token Step) */}
            {code && (
              <div
                onClick={() => {
                  const input = document.getElementById("client-secret-input");
                  input?.focus();
                }}
                className={`group flex gap-4 p-4 rounded-xl border transition-all duration-300 cursor-pointer ${activeField === "clientSecret"
                  ? "bg-violet-950/20 border-violet-500/50 shadow-[0_0_15px_rgba(139,92,246,0.05)]"
                  : "bg-zinc-900/50 border-zinc-800 hover:border-zinc-700"
                  }`}
              >
                <div className={`flex items-center justify-center w-8 h-8 rounded-lg text-sm font-bold border transition-colors ${activeField === "clientSecret"
                  ? "bg-violet-500 border-violet-500 text-white"
                  : "bg-zinc-800 border-zinc-700 text-zinc-400 group-hover:border-zinc-600"
                  }`}>
                  4
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-white text-sm">Exchange Access Token</h3>
                  <p className="text-xs text-zinc-400 mt-1 leading-relaxed">
                    Authorization code received from Shopify. Enter your app's <span className="font-semibold text-zinc-300">Client Secret</span> to request the permanent access token.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer in sidebar */}
        <div className="mt-8 pt-6 border-t border-zinc-800/60 z-10 flex justify-between items-center text-xs text-zinc-500">
          <span>Shopify Auth Utility</span>
          <a href="https://shopify.dev/docs/apps/auth/oauth" target="_blank" rel="noopener noreferrer" className="hover:text-emerald-400 transition-colors flex items-center gap-1">
            Shopify Dev Docs
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
          </a>
        </div>
      </div>

      {/* Right Panel: Interactive Form */}
      <div className="w-full lg:w-7/12 p-8 lg:p-16 flex flex-col justify-center bg-zinc-950 relative">
        <div className="max-w-xl mx-auto w-full z-10">

          {/* Conditional rendering based on whether we have received the authorization code */}
          {!code ? (
            // Phase 1: Installation & Redirection Form
            <>
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-white tracking-tight">OAuth Connection Form</h2>
                <p className="text-zinc-400 text-sm mt-1 font-light">Provide your credentials to initiate Shopify app authorization flow.</p>
              </div>

              <form onSubmit={handleConnectSubmit} className="space-y-6">
                {error && (
                  <div className="p-4 bg-red-950/30 border border-red-500/30 rounded-xl flex items-start gap-3 text-red-200 text-sm animate-pulse">
                    <svg className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <div>
                      <span className="font-semibold">Error:</span> {error}
                    </div>
                  </div>
                )}

                {/* Input 1: Shop URL */}
                <div className="space-y-2">
                  <label htmlFor="shop-url-input" className="block text-sm font-semibold text-zinc-300">
                    Shopify Store URL <span className="text-emerald-400">*</span>
                  </label>
                  <div className="relative">
                    {/* <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-500">
                      <span className="text-sm font-mono">https://</span>
                    </div> */}
                    <input
                      id="shop-url-input"
                      type="text"
                      required
                      placeholder="my-store.myshopify.com"
                      value={shop}
                      onChange={(e) => setShop(e.target.value)}
                      onFocus={() => setActiveField("shop")}
                      onBlur={() => setActiveField(null)}
                      className="block w-full px-4 py-3 rounded-xl bg-zinc-900 border border-zinc-800 text-white placeholder-zinc-500 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
                    />
                  </div>
                </div>

                {/* Input 2: Client ID */}
                <div className="space-y-2">
                  <label htmlFor="client-id-input" className="block text-sm font-semibold text-zinc-300">
                    Client ID <span className="text-emerald-400">*</span>
                  </label>
                  <input
                    id="client-id-input"
                    type="text"
                    required
                    placeholder="12a1xxxxxxxxxxxxxxxxxxxxxxxx"
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    onFocus={() => setActiveField("clientId")}
                    onBlur={() => setActiveField(null)}
                    className="block w-full px-4 py-3 rounded-xl bg-zinc-900 border border-zinc-800 text-white placeholder-zinc-500 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all font-mono"
                  />
                </div>

                {/* Input 3: Scope */}
                <div className="space-y-2">
                  <label htmlFor="scope-input" className="block text-sm font-semibold text-zinc-300">
                    Access Scopes <span className="text-emerald-400">*</span>
                  </label>
                  <textarea
                    id="scope-input"
                    rows={3}
                    required
                    placeholder="read_products, write_products, read_orders"
                    value={scope}
                    onChange={(e) => setScope(e.target.value)}
                    onFocus={() => setActiveField("scope")}
                    onBlur={() => setActiveField(null)}
                    className="block w-full px-4 py-3 rounded-xl bg-zinc-900 border border-zinc-800 text-white placeholder-zinc-500 text-sm focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all font-mono leading-relaxed"
                  />
                  <p className="text-[11px] text-zinc-500 leading-normal">
                    Comma-separated list of scopes required by your application. Consult the Shopify API reference for the full list.
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full flex justify-center items-center gap-2 py-3.5 px-4 border border-transparent rounded-xl text-sm font-bold text-black bg-emerald-500 hover:bg-emerald-400 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-[0_4px_20px_rgba(16,185,129,0.15)] hover:shadow-[0_4px_25px_rgba(16,185,129,0.25)] cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-black" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        Redirecting to Shopify...
                      </>
                    ) : (
                      <>
                        Install app &Initiate OAuth Handshake
                        <svg className="w-4 h-4 ml-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                        </svg>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Real-time generated URL preview container */}
              {generatedUrl && (
                <div className="mt-8 p-4 rounded-xl bg-zinc-900/40 border border-zinc-800/80 animate-fade-in">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">OAuth URL Preview</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(generatedUrl);
                        alert("URL copied to clipboard!");
                      }}
                      className="text-[11px] text-emerald-400 hover:text-emerald-300 transition-colors font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                      </svg>
                      Copy URL
                    </button>
                  </div>
                  <div className="text-xs font-mono bg-zinc-950 p-3 rounded-lg border border-zinc-800 text-zinc-400 break-all select-all max-h-24 overflow-y-auto">
                    {generatedUrl}
                  </div>
                </div>
              )}
            </>
          ) : (
            // Phase 2: Access Token Exchange Form (Displayed after redirect containing 'code')
            <>
              <div className="mb-6 flex justify-between items-center">
                <div>
                  <h2 className="text-2xl font-bold text-white tracking-tight">Access Token Generator</h2>
                  <p className="text-zinc-400 text-sm mt-1 font-light">Exchange your authorization code for a permanent access token.</p>
                </div>
                <button
                  onClick={handleStartOver}
                  className="px-3.5 py-1.5 rounded-lg border border-zinc-850 bg-zinc-900 text-zinc-400 hover:text-white hover:border-zinc-700 text-xs transition-colors cursor-pointer"
                >
                  &larr; Start Over
                </button>
              </div>

              <form onSubmit={handleTokenSubmit} className="space-y-5">
                {error && (
                  <div className="p-4 bg-red-950/30 border border-red-500/30 rounded-xl flex items-start gap-3 text-red-200 text-sm animate-pulse">
                    <svg className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <div>
                      <span className="font-semibold">Exchange Error:</span> {error}
                    </div>
                  </div>
                )}

                {/* Input: Shop URL (Info only) */}
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-zinc-400">
                    Target Shopify Store
                  </label>
                  <input
                    type="text"
                    disabled
                    value={shop}
                    className="block w-full px-4 py-3 rounded-xl bg-zinc-900/50 border border-zinc-850 text-zinc-500 text-sm font-mono cursor-not-allowed"
                  />
                </div>

                {/* Input: Authorization Code (Non editable) */}
                <div className="space-y-2">
                  <label htmlFor="code-input" className="block text-sm font-semibold text-zinc-300">
                    Authorization Code <span className="text-zinc-500 text-xs">(Non-editable)</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-500">
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                      </svg>
                    </div>
                    <input
                      id="code-input"
                      type="text"
                      readOnly
                      value={code}
                      className="block w-full pl-10 pr-4 py-3 rounded-xl bg-zinc-900/50 border border-zinc-850 text-zinc-400 text-sm font-mono select-all cursor-default focus:outline-none"
                    />
                  </div>
                </div>

                {/* Input: Client ID (Pre-filled, editable if needed) */}
                <div className="space-y-2">
                  <label htmlFor="token-client-id" className="block text-sm font-semibold text-zinc-300">
                    Client ID <span className="text-emerald-400">*</span>
                  </label>
                  <input
                    id="token-client-id"
                    type="text"
                    required
                    placeholder="shpca_xxxxxxxxxxxxxxxxxxxxxxxx"
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    onFocus={() => setActiveField("clientId")}
                    onBlur={() => setActiveField(null)}
                    className="block w-full px-4 py-3 rounded-xl bg-zinc-900 border border-zinc-800 text-white placeholder-zinc-500 text-sm font-mono focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
                  />
                </div>

                {/* Input: Client Secret */}
                <div className="space-y-2">
                  <label htmlFor="client-secret-input" className="block text-sm font-semibold text-zinc-300">
                    Client Secret <span className="text-emerald-400">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="client-secret-input"
                      type={showSecret ? "text" : "password"}
                      required
                      placeholder="shpss_xxxxxxxxxxxxxxxxxxxxxxxx"
                      value={clientSecret}
                      onChange={(e) => setClientSecret(e.target.value)}
                      onFocus={() => setActiveField("clientSecret")}
                      onBlur={() => setActiveField(null)}
                      className="block w-full pl-4 pr-10 py-3 rounded-xl bg-zinc-900 border border-zinc-800 text-white placeholder-zinc-500 text-sm font-mono focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret(!showSecret)}
                      className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-500 hover:text-zinc-300 cursor-pointer"
                    >
                      {showSecret ? (
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                        </svg>
                      ) : (
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                {/* Exchange Submit Button */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full flex justify-center items-center gap-2 py-3.5 px-4 border border-transparent rounded-xl text-sm font-bold text-white bg-violet-600 hover:bg-violet-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-violet-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-[0_4px_20px_rgba(124,58,237,0.15)] hover:shadow-[0_4px_25px_rgba(124,58,237,0.25)] cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                        Exchanging Credentials...
                      </>
                    ) : (
                      <>
                        Generate Access Token
                        <svg className="w-4 h-4 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                        </svg>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Access Token Results Presentation */}
              {tokenResponse && (
                <div className="mt-6 rounded-xl bg-zinc-900/60 border border-emerald-500/20 animate-fade-in overflow-hidden">
                  {/* Header */}
                  <div className="flex justify-between items-center px-4 py-3 border-b border-zinc-800/70">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                      <span className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">Exchange Successful</span>
                    </div>
                    <button
                      onClick={downloadJson}
                      className="text-[11px] text-emerald-400 hover:text-emerald-300 transition-colors font-medium flex items-center gap-1 cursor-pointer bg-emerald-950/30 border border-emerald-800/40 px-2.5 py-1 rounded-lg"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                      Download JSON
                    </button>
                  </div>

                  <div className="p-4 space-y-4">
                    {/* Store Info Cards */}
                    {tokenResponse.store_info && (
                      <div>
                        <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Store Details</div>
                        <div className="grid grid-cols-2 gap-2">
                          {tokenResponse.store_info.name && (
                            <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-2.5">
                              <div className="text-[10px] text-zinc-500 mb-0.5">Store Name</div>
                              <div className="text-xs font-semibold text-white truncate">{tokenResponse.store_info.name}</div>
                            </div>
                          )}
                          {tokenResponse.store_info.email && (
                            <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-2.5">
                              <div className="text-[10px] text-zinc-500 mb-0.5">Email</div>
                              <div className="text-xs font-semibold text-white truncate">{tokenResponse.store_info.email}</div>
                            </div>
                          )}
                          {tokenResponse.store_info.owner_name && (
                            <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-2.5">
                              <div className="text-[10px] text-zinc-500 mb-0.5">Owner</div>
                              <div className="text-xs font-semibold text-white truncate">{tokenResponse.store_info.owner_name}</div>
                            </div>
                          )}
                          {tokenResponse.store_info.plan_name && (
                            <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-2.5">
                              <div className="text-[10px] text-zinc-500 mb-0.5">Shopify Plan</div>
                              <div className="text-xs font-semibold text-emerald-400 capitalize">{tokenResponse.store_info.plan_name}</div>
                            </div>
                          )}
                          {(tokenResponse.store_info.city || tokenResponse.store_info.country_name) && (
                            <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-2.5">
                              <div className="text-[10px] text-zinc-500 mb-0.5">Location</div>
                              <div className="text-xs font-semibold text-white truncate">
                                {[tokenResponse.store_info.city, tokenResponse.store_info.province, tokenResponse.store_info.country_name].filter(Boolean).join(", ")}
                              </div>
                            </div>
                          )}
                          {tokenResponse.store_info.timezone && (
                            <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-2.5">
                              <div className="text-[10px] text-zinc-500 mb-0.5">Timezone</div>
                              <div className="text-xs font-semibold text-white truncate">{tokenResponse.store_info.timezone}</div>
                            </div>
                          )}
                          {tokenResponse.store_info.currency && (
                            <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-2.5">
                              <div className="text-[10px] text-zinc-500 mb-0.5">Currency</div>
                              <div className="text-xs font-semibold text-white">{tokenResponse.store_info.currency}</div>
                            </div>
                          )}
                          {tokenResponse.store_info.domain && (
                            <div className="bg-zinc-950 rounded-lg border border-zinc-800 p-2.5">
                              <div className="text-[10px] text-zinc-500 mb-0.5">Domain</div>
                              <div className="text-xs font-semibold text-white truncate">{tokenResponse.store_info.domain}</div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Expiry Info */}
                    {tokenResponse.expiry_info && (
                      <div>
                        <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Token Expiry</div>
                        <div className="flex items-center gap-2 bg-zinc-950 rounded-lg border border-zinc-800 px-3 py-2.5">
                          <svg className="w-4 h-4 text-amber-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          {tokenResponse.expiry_info.expires_at_readable ? (
                            <div>
                              <span className="text-xs text-amber-400 font-semibold">Expires: </span>
                              <span className="text-xs text-white">{tokenResponse.expiry_info.expires_at_readable}</span>
                              <span className="text-[10px] text-zinc-500 ml-2">({tokenResponse.expiry_info.expires_in_seconds}s)</span>
                            </div>
                          ) : (
                            <span className="text-xs text-emerald-400 font-semibold">{tokenResponse.expiry_info.expires_in_seconds}</span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Access Token */}
                    {tokenResponse.access_token && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Access Token</div>
                        <div className="flex items-center justify-between gap-3 bg-zinc-950 px-3.5 py-2.5 rounded-lg border border-zinc-800 font-mono text-sm text-emerald-400 break-all select-all">
                          <span>{tokenResponse.access_token}</span>
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(tokenResponse.access_token);
                              alert("Access token copied!");
                            }}
                            className="text-zinc-500 hover:text-zinc-300 transition-colors flex-shrink-0 cursor-pointer"
                          >
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Scopes */}
                    {tokenResponse.scope && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Granted Scopes</div>
                        <div className="flex flex-wrap gap-1.5">
                          {tokenResponse.scope.split(",").map((s: string) => (
                            <span key={s.trim()} className="px-2 py-0.5 rounded-md bg-violet-950/50 border border-violet-800/40 text-violet-300 text-[11px] font-mono">
                              {s.trim()}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Full JSON */}
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">Full JSON Response</div>
                      <pre className="text-xs font-mono bg-zinc-950 p-3 rounded-lg border border-zinc-800 text-zinc-400 overflow-x-auto max-h-48 scrollbar-thin">
                        {JSON.stringify(tokenResponse, null, 2)}
                      </pre>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

        </div>
      </div>
    </div>
  );
}
