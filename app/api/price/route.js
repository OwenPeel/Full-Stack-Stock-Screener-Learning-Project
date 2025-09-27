import yahooFinance from "yahoo-finance2";

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const ticker = (searchParams.get("ticker") || "AAPL").toUpperCase();

  console.log(`[PRICE API] Fetching current quote for ${ticker}`);

  try {
    const quote = await yahooFinance.quote(ticker);
    
    console.log(`[PRICE API] Quote data for ${ticker}:`, {
      regularMarketPrice: quote.regularMarketPrice,
      price: quote.price,
      currency: quote.currency
    });
    
    return Response.json({ 
      ticker: ticker,
      price: quote.regularMarketPrice || quote.price || 0,
      currency: quote.currency || 'USD'
    });
  } catch (e) {
    console.error('[PRICE API] Yahoo Finance quote error:', e);
    return new Response(
      JSON.stringify({ error: e?.message || "Failed to fetch quote" }), 
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}

// Helper function to convert period to start date
function getStartDate(period) {
  const now = new Date();
  const periodMap = {
    '5d': 5 * 24 * 60 * 60 * 1000,
    '1mo': 30 * 24 * 60 * 60 * 1000,
    '3mo': 90 * 24 * 60 * 60 * 1000,
    '6mo': 180 * 24 * 60 * 60 * 1000,
    '1y': 365 * 24 * 60 * 60 * 1000
  };
  
  const milliseconds = periodMap[period] || periodMap['1mo'];
  return new Date(now.getTime() - milliseconds);
}
