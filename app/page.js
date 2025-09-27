"use client";
import { useEffect, useState } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts";

export default function BacktestingStockScreener() {
  const [tickers, setTickers] = useState("AAPL,MSFT,GOOGL,TSLA,AMZN");
  const [results, setResults] = useState([]);
  const [backtestResults, setBacktestResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [backtestLoading, setBacktestLoading] = useState(false);
  const [selectedStock, setSelectedStock] = useState(null);
  const [backtestPeriod, setBacktestPeriod] = useState("1y");
  const [debugMode, setDebugMode] = useState(false);

  // Calculate SMA
  const calculateSMA = (data, period, endIndex = data.length) => {
    if (endIndex < period) return null;
    const startIndex = Math.max(0, endIndex - period);
    const slice = data.slice(startIndex, endIndex);
    const sum = slice.reduce((acc, item) => acc + item.c, 0);
    return sum / slice.length;
  };

  // Calculate RSI
  const calculateRSI = (data, period = 14, endIndex = data.length) => {
    if (endIndex < period + 1) return null;
    
    let gains = 0;
    let losses = 0;
    
    for (let i = Math.max(1, endIndex - period); i < endIndex; i++) {
      const change = data[i].c - data[i - 1].c;
      if (change > 0) gains += change;
      else losses += Math.abs(change);
    }
    
    const avgGain = gains / period;
    const avgLoss = losses / period;
    
    if (avgLoss === 0) return 100;
    
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
  };

  // Calculate Average Volume
  const calculateAvgVolume = (data, period = 20, endIndex = data.length) => {
    if (endIndex < period) return null;
    const startIndex = Math.max(0, endIndex - period);
    const slice = data.slice(startIndex, endIndex);
    const sum = slice.reduce((acc, item) => acc + (item.v || 0), 0);
    return sum / slice.length;
  };

  // Stock analysis function (now with endIndex for backtesting)
  const analyzeStock = (ticker, data, endIndex = data.length) => {
    if (!data || endIndex < 200) {
      return { 
        ticker, 
        error: `Insufficient data (${endIndex} days)`, 
        stars: 0,
        currentPrice: "N/A",
        sma50: "N/A",
        sma200: "N/A",
        rsi14: "N/A",
        currentVolume: "N/A",
        avgVolume: "N/A",
        smaScore: 0,
        rsiScore: 0,
        volumeScore: 0,
        finalScore: "0.00",
        data: []
      };
    }

    const currentPrice = data[endIndex - 1].c;
    const currentVolume = data[endIndex - 1].v || 0;
    
    const sma50 = calculateSMA(data, 50, endIndex);
    const sma200 = calculateSMA(data, 200, endIndex);
    const rsi14 = calculateRSI(data, 14, endIndex);
    const avgVolume = calculateAvgVolume(data, 20, endIndex);

    if (!sma50 || !sma200 || !rsi14 || !avgVolume) {
      return {
        ticker,
        error: "Calculation failed",
        stars: 0,
        currentPrice: currentPrice?.toFixed(2) || "N/A",
        finalScore: "0.00",
        data: []
      };
    }

    // Scoring logic (same as before)
    let smaScore = 0;
    if (currentPrice > sma50 && sma50 > sma200) {
      smaScore = 1;
    } else if (currentPrice > sma50) {
      smaScore = 0.5;
    }

    let rsiScore = 0;
    if (rsi14 < 30) {
      rsiScore = 1;
    } else if (rsi14 >= 30 && rsi14 <= 70) {
      rsiScore = 0.5;
    }

    let volumeScore = 0;
    if (currentVolume > 1.5 * avgVolume) {
      volumeScore = 1;
    } else if (currentVolume > avgVolume) {
      volumeScore = 0.5;
    }

    const finalScore = (smaScore * 0.5) + (rsiScore * 0.3) + (volumeScore * 0.2);
    const stars = Math.round(finalScore * 5);

    return {
      ticker,
      stars,
      currentPrice: currentPrice.toFixed(2),
      sma50: sma50.toFixed(2),
      sma200: sma200.toFixed(2),
      rsi14: rsi14.toFixed(1),
      currentVolume: currentVolume.toLocaleString(),
      avgVolume: avgVolume.toLocaleString(),
      smaScore,
      rsiScore,
      volumeScore,
      finalScore: finalScore.toFixed(2),
      date: data[endIndex - 1].d,
      data: data.slice(Math.max(0, endIndex - 60), endIndex)
    };
  };

  // Load stock data
  const loadStockData = async (ticker) => {
    try {
      const res = await fetch(`/api/prices?ticker=${encodeURIComponent(ticker)}&period=5y`);
      const json = await res.json();
      
      if (!res.ok) throw new Error(json.error || "Failed");
      if (!json.data || !Array.isArray(json.data)) return null;
      
      return json.data;
    } catch (e) {
      console.error(`Error loading ${ticker}:`, e);
      return null;
    }
  };

  // Current analysis
  const analyzeAllStocks = async () => {
    setLoading(true);
    setResults([]);
    
    const tickerList = tickers.split(',').map(t => t.trim().toUpperCase()).filter(t => t);
    const analysisResults = [];

    for (const ticker of tickerList) {
      const data = await loadStockData(ticker);
      const analysis = analyzeStock(ticker, data);
      analysisResults.push(analysis);
    }

    analysisResults.sort((a, b) => b.stars - a.stars);
    setResults(analysisResults);
    setLoading(false);
  };

  // BACKTESTING FUNCTION
  const runBacktest = async () => {
    setBacktestLoading(true);
    setBacktestResults([]);
    
    const tickerList = tickers.split(',').map(t => t.trim().toUpperCase()).filter(t => t);
    const backtestData = [];
    
    // Days to look back for backtesting
    const periodDays = {
      '3mo': 90,
      '6mo': 180,
      '1y': 252,
      '2y': 504
    };
    
    const lookbackDays = periodDays[backtestPeriod] || 252;

    for (const ticker of tickerList) {
      const data = await loadStockData(ticker);
      if (!data || data.length < 400) continue; // Need extra data for backtesting

      const trades = [];
      const performanceOverTime = [];
      
      // Test every 5 days (weekly) over the backtest period
      for (let i = data.length - lookbackDays; i < data.length - 5; i += 5) {
        if (i < 200) continue; // Need 200 days for calculations
        
        const analysis = analyzeStock(ticker, data, i);
        if (analysis.error) continue;
        
        const buyDate = data[i - 1].d;
        const buyPrice = data[i - 1].c;
        const sellDate = data[i + 4].d; // Hold for 5 days
        const sellPrice = data[i + 4].c;
        const return5d = ((sellPrice - buyPrice) / buyPrice) * 100;
        
        trades.push({
          date: buyDate,
          stars: analysis.stars,
          buyPrice: buyPrice.toFixed(2),
          sellPrice: sellPrice.toFixed(2),
          return5d: return5d.toFixed(2),
          finalScore: analysis.finalScore
        });
      }
      
      // Calculate performance by star rating
      const performanceByStars = {};
      for (let stars = 1; stars <= 5; stars++) {
        const starTrades = trades.filter(t => t.stars === stars);
        if (starTrades.length > 0) {
          const avgReturn = starTrades.reduce((acc, t) => acc + parseFloat(t.return5d), 0) / starTrades.length;
          const winRate = starTrades.filter(t => parseFloat(t.return5d) > 0).length / starTrades.length * 100;
          performanceByStars[stars] = {
            count: starTrades.length,
            avgReturn: avgReturn.toFixed(2),
            winRate: winRate.toFixed(1)
          };
        } else {
          performanceByStars[stars] = { count: 0, avgReturn: "0.00", winRate: "0.0" };
        }
      }
      
      backtestData.push({
        ticker,
        totalTrades: trades.length,
        performanceByStars,
        allTrades: trades.slice(-20) // Last 20 trades for detail view
      });
    }
    
    setBacktestResults(backtestData);
    setBacktestLoading(false);
  };

  const getStarDisplay = (stars) => {
    return '⭐'.repeat(stars) + '☆'.repeat(5 - stars);
  };

  const getRecommendation = (stars) => {
    if (stars >= 4) return { text: "STRONG BUY", color: "#28a745" };
    if (stars >= 3) return { text: "BUY", color: "#17a2b8" };
    if (stars >= 2) return { text: "HOLD", color: "#ffc107" };
    return { text: "AVOID", color: "#dc3545" };
  };

  return (
    <main style={{ padding: 24, maxWidth: 1400 }}>
      <h1>📊 Stock Screener with Backtesting</h1>
      <p style={{ color: '#666', marginBottom: 20 }}>
        Analyze stocks and backtest the strategy on historical data
      </p>

      {/* Input Section */}
      <div style={{ marginBottom: 20, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          value={tickers}
          onChange={(e) => setTickers(e.target.value)}
          placeholder="Enter tickers (e.g., AAPL,MSFT,GOOGL)"
          style={{ 
            padding: 12, 
            fontSize: 16, 
            width: '300px',
            border: '2px solid #ddd',
            borderRadius: 6
          }}
        />
        <button 
          onClick={analyzeAllStocks}
          disabled={loading}
          style={{ 
            padding: '12px 24px', 
            fontSize: 16, 
            backgroundColor: '#007acc',
            color: 'white',
            border: 'none',
            borderRadius: 6,
            cursor: loading ? 'not-allowed' : 'pointer',
            opacity: loading ? 0.6 : 1
          }}
        >
          {loading ? 'Analyzing...' : 'Analyze Now'}
        </button>

        <select
          value={backtestPeriod}
          onChange={(e) => setBacktestPeriod(e.target.value)}
          style={{ 
            padding: 12, 
            fontSize: 16,
            border: '2px solid #ddd',
            borderRadius: 6
          }}
        >
          <option value="3mo">3 Months</option>
          <option value="6mo">6 Months</option>
          <option value="1y">1 Year</option>
          <option value="2y">2 Years</option>
        </select>

        <button 
          onClick={runBacktest}
          disabled={backtestLoading}
          style={{ 
            padding: '12px 24px', 
            fontSize: 16, 
            backgroundColor: '#28a745',
            color: 'white',
            border: 'none',
            borderRadius: 6,
            cursor: backtestLoading ? 'not-allowed' : 'pointer',
            opacity: backtestLoading ? 0.6 : 1
          }}
        >
          {backtestLoading ? 'Backtesting...' : 'Run Backtest'}
        </button>
      </div>

      {/* Current Analysis Results */}
      {results.length > 0 && (
        <div style={{ marginBottom: 30 }}>
          <h2>📈 Current Analysis</h2>
          <div style={{ display: 'grid', gridTemplateColumns: selectedStock ? '2fr 1fr' : '1fr', gap: 20 }}>
            {/* Results Table */}
            <div>
              <table style={{ 
                width: '100%', 
                borderCollapse: 'collapse',
                backgroundColor: 'white',
                boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                borderRadius: 8,
                marginBottom: 20
              }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8f9fa' }}>
                    <th style={{ padding: 12, textAlign: 'left' }}>Ticker</th>
                    <th style={{ padding: 12, textAlign: 'center' }}>Rating</th>
                    <th style={{ padding: 12, textAlign: 'center' }}>Recommendation</th>
                    <th style={{ padding: 12, textAlign: 'right' }}>Price</th>
                    <th style={{ padding: 12, textAlign: 'right' }}>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((result) => {
                    const rec = getRecommendation(result.stars);
                    return (
                      <tr 
                        key={result.ticker} 
                        onClick={() => setSelectedStock(result)}
                        style={{ 
                          borderBottom: '1px solid #dee2e6',
                          cursor: 'pointer',
                          backgroundColor: selectedStock?.ticker === result.ticker ? '#e3f2fd' : 'transparent'
                        }}
                        onMouseEnter={(e) => e.target.parentNode.style.backgroundColor = selectedStock?.ticker === result.ticker ? '#e3f2fd' : '#f5f5f5'}
                        onMouseLeave={(e) => {
                          if (selectedStock?.ticker !== result.ticker) {
                            e.target.parentNode.style.backgroundColor = 'transparent';
                          }
                        }}
                      >
                        <td style={{ padding: 12, fontWeight: 'bold' }}>{result.ticker}</td>
                        <td style={{ padding: 12, textAlign: 'center', fontSize: 18 }}>
                          {getStarDisplay(result.stars)}
                        </td>
                        <td style={{ padding: 12, textAlign: 'center' }}>
                          <span style={{ 
                            color: rec.color, 
                            fontWeight: 'bold',
                            fontSize: 12,
                            padding: '4px 8px',
                            borderRadius: 4,
                            backgroundColor: rec.color + '20'
                          }}>
                            {rec.text}
                          </span>
                        </td>
                        <td style={{ padding: 12, textAlign: 'right' }}>${result.currentPrice}</td>
                        <td style={{ padding: 12, textAlign: 'right' }}>{result.finalScore}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Stock Details Panel */}
            {selectedStock && (
              <div>
                <h3>{selectedStock.ticker} Details</h3>
                <div style={{ 
                  backgroundColor: 'white',
                  padding: 20,
                  borderRadius: 8,
                  boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
                  marginBottom: 20
                }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
                    <div><strong>Current Price:</strong> ${selectedStock.currentPrice}</div>
                    <div><strong>SMA 50:</strong> ${selectedStock.sma50}</div>
                    <div><strong>SMA 200:</strong> ${selectedStock.sma200}</div>
                    <div><strong>RSI (14):</strong> {selectedStock.rsi14}</div>
                    <div><strong>Current Volume:</strong> {selectedStock.currentVolume}</div>
                    <div><strong>Avg Volume:</strong> {selectedStock.avgVolume}</div>
                  </div>
                  
                  <div style={{ padding: 12, backgroundColor: '#f8f9fa', borderRadius: 4 }}>
                    <strong>Score Breakdown:</strong>
                    <div style={{ fontSize: 14, marginTop: 8 }}>
                      • Trend (50%): {(selectedStock.smaScore * 0.5).toFixed(2)} 
                      • Momentum (30%): {(selectedStock.rsiScore * 0.3).toFixed(2)}
                      • Volume (20%): {(selectedStock.volumeScore * 0.2).toFixed(2)}
                    </div>
                    <div style={{ marginTop: 8, fontWeight: 'bold' }}>
                      Final Score: {selectedStock.finalScore}/1.00
                    </div>
                  </div>
                </div>

                {/* Mini Chart */}
                {selectedStock.data && selectedStock.data.length > 0 ? (
                  <div style={{ height: 200, backgroundColor: 'white', padding: 10, borderRadius: 8, boxShadow: '0 2px 4px rgba(0,0,0,0.1)' }}>
                    <h4 style={{ margin: '0 0 10px 0' }}>60-Day Price Chart</h4>
                    <ResponsiveContainer>
                      <LineChart data={selectedStock.data}>
                        <XAxis 
                          dataKey="d" 
                          tick={{ fontSize: 10 }}
                          tickFormatter={(value) => {
                            const date = new Date(value);
                            return `${date.getMonth() + 1}/${date.getDate()}`;
                          }}
                        />
                        <YAxis 
                          tick={{ fontSize: 10 }}
                          domain={['dataMin - 5', 'dataMax + 5']}
                        />
                        <Tooltip 
                          labelFormatter={(value) => new Date(value).toLocaleDateString()}
                          formatter={(value) => [`${value}`, 'Price']}
                        />
                        <Line type="monotone" dataKey="c" stroke="#007acc" strokeWidth={2} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div style={{ height: 200, backgroundColor: 'white', padding: 10, borderRadius: 8, boxShadow: '0 2px 4px rgba(0,0,0,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <p style={{ color: '#666' }}>Chart data not available</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Backtest Results */}
      {backtestResults.length > 0 && (
        <div>
          <h2>⏰ Backtest Results ({backtestPeriod})</h2>
          <p style={{ color: '#666', marginBottom: 20 }}>
            5-day forward returns by star rating (buying at signal, selling 5 days later)
          </p>

          {backtestResults.map((stock) => (
            <div key={stock.ticker} style={{ 
              backgroundColor: 'white',
              padding: 20,
              borderRadius: 8,
              boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
              marginBottom: 20
            }}>
              <h3>{stock.ticker} - {stock.totalTrades} trades tested</h3>
              
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 16, marginBottom: 20 }}>
                {[1,2,3,4,5].map(stars => {
                  const perf = stock.performanceByStars[stars];
                  return (
                    <div key={stars} style={{
                      padding: 16,
                      border: '2px solid #ddd',
                      borderRadius: 8,
                      textAlign: 'center',
                      backgroundColor: parseFloat(perf.avgReturn) > 0 ? '#f0fff0' : '#fff0f0'
                    }}>
                      <div style={{ fontSize: 18, marginBottom: 8 }}>
                        {getStarDisplay(stars)}
                      </div>
                      <div style={{ fontSize: 14, color: '#666' }}>
                        {perf.count} trades
                      </div>
                      <div style={{ 
                        fontSize: 20, 
                        fontWeight: 'bold',
                        color: parseFloat(perf.avgReturn) > 0 ? '#28a745' : '#dc3545'
                      }}>
                        {perf.avgReturn}%
                      </div>
                      <div style={{ fontSize: 12, color: '#666' }}>
                        {perf.winRate}% win rate
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Performance Chart */}
              <div style={{ height: 200 }}>
                <h4>Average 5-Day Return by Star Rating</h4>
                <ResponsiveContainer>
                  <BarChart data={[1,2,3,4,5].map(stars => ({
                    stars: `${stars}⭐`,
                    return: parseFloat(stock.performanceByStars[stars].avgReturn),
                    count: stock.performanceByStars[stars].count
                  }))}>
                    <XAxis dataKey="stars" />
                    <YAxis />
                    <Tooltip formatter={(value, name) => [
                      name === 'return' ? `${value}%` : value,
                      name === 'return' ? 'Avg Return' : 'Trade Count'
                    ]} />
                    <Bar dataKey="return" fill="#007acc" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          ))}
        </div>
      )}

      {(loading || backtestLoading) && (
        <div style={{ textAlign: 'center', padding: 40 }}>
          <p>
            {loading && '🔍 Analyzing current stocks...'}
            {backtestLoading && '⏰ Running backtest on historical data...'}
          </p>
        </div>
      )}
    </main>
  );
}