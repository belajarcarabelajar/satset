import { useState, useEffect } from 'react';
import { CURRENCY_RATES } from '@/components/pricing/PricingData';

interface ExchangeRateData {
  rate: number;
  timestamp: number;
}

const CACHE_KEY = 'satset_exchange_rate_idr';
const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours

export function useCurrencyRate() {
  const [rate, setRate] = useState<number>(CURRENCY_RATES.IDR);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const fetchRate = async () => {
      try {
        // Check cache first
        const cached = localStorage.getItem(CACHE_KEY);
        if (cached) {
          const data: ExchangeRateData = JSON.parse(cached);
          const age = Date.now() - data.timestamp;
          
          if (age < CACHE_DURATION) {
            setRate(data.rate);
            return;
          }
        }

        setIsLoading(true);
        // Using a free API for IDR rate (USD base)
        const response = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
        
        if (!response.ok) {
          throw new Error('Failed to fetch exchange rate');
        }

        const data = await response.json();
        const idrRate = data.rates?.IDR;

        if (idrRate) {
          setRate(idrRate);
          // Update cache
          localStorage.setItem(CACHE_KEY, JSON.stringify({
            rate: idrRate,
            timestamp: Date.now()
          }));
        }
      } catch (err) {
        console.info('Currency fetch failed, using fallback:', err);
        setError(err instanceof Error ? err : new Error('Unknown error'));
        // Fallback is already set as initial state
      } finally {
        setIsLoading(false);
      }
    };

    fetchRate();
  }, []);

  return { rate, isLoading, error };
}
