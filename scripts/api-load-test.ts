import https from 'https';

const API_URL = 'https://satset.belajarcarabelajar.com';
const CONCURRENCY = 10;
const TOTAL_REQUESTS = 50;

console.log(`🚀 Starting API Load Test against ${API_URL}`);
console.log(`Concurrency: ${CONCURRENCY} | Total Requests: ${TOTAL_REQUESTS}\n`);

let completedReqs = 0;
let errors = 0;
const start = Date.now();
const latencies = [];

const makeRequest = () => {
    return new Promise((resolve) => {
        const reqStart = Date.now();
        https.get(API_URL, (res) => {
            // Just consume the stream
            res.on('data', () => { });
            res.on('end', () => {
                const duration = Date.now() - reqStart;
                latencies.push(duration);
                completedReqs++;

                if (res.statusCode >= 500) errors++;
                resolve();
            });
        }).on('error', (err) => {
            console.error(err.message);
            errors++;
            completedReqs++;
            resolve();
        });
    });
};

const run = async () => {
    // Simple queue system
    const queue = Array.from({ length: TOTAL_REQUESTS }, () => makeRequest);

    const workers = Array.from({ length: CONCURRENCY }, async () => {
        while (queue.length > 0) {
            const task = queue.shift();
            await task();
        }
    });

    await Promise.all(workers);

    const totalTime = Date.now() - start;
    const avgLatency = latencies.length ? latencies.reduce((a, b) => a + b) / latencies.length : 0;
    const maxLatency = Math.max(...(latencies.length ? latencies : [0]));
    const p95 = latencies.length ? latencies.sort((a, b) => a - b)[Math.floor(latencies.length * 0.95)] : 0;
    const rps = (TOTAL_REQUESTS / (totalTime / 1000)).toFixed(2);

    console.log('✅ Test Completed!');
    console.log('----------------------------------------');
    console.log(`Total Time:        ${totalTime}ms`);
    console.log(`Throughput:        ${rps} req/sec`);
    console.log(`Avg Latency (TTFB):${Math.round(avgLatency)}ms`);
    console.log(`p95 Latency:       ${Math.round(p95)}ms`);
    console.log(`Max Latency:       ${Math.round(maxLatency)}ms`);
    console.log(`Error Rate:        ${((errors / TOTAL_REQUESTS) * 100).toFixed(2)}%`);
    console.log('----------------------------------------');

    if (avgLatency > 500) {
        console.log('⚠️ WARNING: Average latency is very high!');
    } else {
        console.log('✅ Server processing time is healthy.');
    }

    if (errors > 0) {
        console.log('❌ FAIL: Errors occurred during test.');
    }
};

run();
