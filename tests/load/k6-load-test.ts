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

// Default is the local Pages dev server (wrangler pages dev).
const BASE_URL = __ENV.BASE_URL || 'http://localhost:8788';

export default function () {
    // Health check (simulates external monitoring like UptimeRobot)
    const healthRes = http.get(`${BASE_URL}/api/health`);

    check(healthRes, {
        'health status is 200': (r) => r.status === 200,
    });

    // Small delay to simulate user reading the page
    sleep(1);
}
