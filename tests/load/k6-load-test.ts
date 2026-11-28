import http from 'k6/http';
import { check, sleep } from 'k6';

// ─── K6 Configuration ───
export const options = {
    // Simulating a 10x traffic spike (e.g., normal is 10 VUs, jumping to 100 VUs)
    stages: [
        { duration: '30s', target: 20 },  // Ramp up to normal traffic
        { duration: '1m', target: 20 },   // Sustain normal traffic
        { duration: '30s', target: 100 }, // Spike to 10x traffic
        { duration: '1m', target: 100 },  // Sustain 10x spike
        { duration: '30s', target: 0 },   // Scale down
    ],
    thresholds: {
        // 99% of requests must complete below 200ms
        http_req_duration: ['p(99)<200'],
        // Failure rate must be < 0.1% for 99.9% uptime validation
        http_req_failed: ['rate<0.001'],
    },
};

// Replace with actual production/staging Supabase URL and Anon Key in CI/CD pipeline
const SUPABASE_URL = __ENV.SUPABASE_URL || 'http://localhost:54321';
const SUPABASE_ANON_KEY = __ENV.SUPABASE_ANON_KEY || 'dummy_key';

export default function () {
    // 1. Health Check (Simulates external monitoring like UptimeRobot)
    const healthRes = http.get(`${SUPABASE_URL}/functions/v1/health-check`, {
        headers: {
            'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        },
    });

    check(healthRes, {
        'health-check status is 200': (r) => r.status === 200,
    });

    // 2. Simulate Frontend Loading Public Config
    const publicConfigRes = http.get(`${SUPABASE_URL}/rest/v1/profiles?select=id&limit=1`, {
        headers: {
            'apikey': SUPABASE_ANON_KEY,
            'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        },
    });

    check(publicConfigRes, {
        'public read config is 200': (r) => r.status === 200,
    });

    // Small delay to simulate user reading the page
    sleep(1);
}
