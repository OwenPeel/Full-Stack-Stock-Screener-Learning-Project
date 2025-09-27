import yahooFinance from "yahoo-finance2";

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const ticker = (searchParams.get("ticker") || "AAPL").toUpperCase();
  const period = searchParams.get("period") || "1mo";

  console.log(`[PRICES API] Fetching ${period} historical data for ${ticker}`);

  try {
    // Use the correct parameter name for yahoo-finance2
    const result = await yahooFinance.chart(ticker, { 
      period1: getStartDate(period), 
      period2: new Date(),
      interval: "1d"
    });
    
    console.log(`[PRICES API] Raw data for ${ticker}:`, { 
      quotesLength: result.quotes?.length, 
      sample: result.quotes?.slice(0, 2) 
    });
    
    if (!result.quotes || result.quotes.length === 0) {
      throw new Error("No historical data returned from Yahoo Finance");
    }
    
    const data = result.quotes.map((q, index) => {
      return {
        d: q.date.toISOString().slice(0, 10), // YYYY-MM-DD format
        c: q.close, // Closing price
        v: q.volume || 0 // Volume (default to 0 if missing)
      };
    });
    
    console.log(`[PRICES API] Processed data for ${ticker}:`, { 
      dataLength: data.length, 
      firstEntry: data[0],
      lastEntry: data[data.length - 1]
    });
    
    return Response.json({ ticker, period, data });
  } catch (e) {
    console.error('[PRICES API] Yahoo Finance API error:', e);
    return new Response(JSON.stringify({ error: e?.message || "Failed to fetch historical data" }), { 
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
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
    '1y': 365 * 24 * 60 * 60 * 1000,
    '5y': 5 * 365 * 24 * 60 * 60 * 1000
  };
  
  const milliseconds = periodMap[period] || periodMap['1mo'];
  const startDate = new Date(now.getTime() - milliseconds);
  
  console.log(`[PRICES API] Period ${period}: from ${startDate.toISOString().slice(0, 10)} to ${now.toISOString().slice(0, 10)}`);
  
  return startDate;
}