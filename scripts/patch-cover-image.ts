import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

// ─── Parse .env / .env.local ──────────────────────────────────────────────────
const envVars = {};
for (const file of ['.env', '.env.local']) {
    try {
        const content = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
        content.split('\n').forEach(line => {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) return;
            const eqIdx = trimmed.indexOf('=');
            if (eqIdx !== -1) {
                envVars[trimmed.slice(0, eqIdx).trim()] = trimmed.slice(eqIdx + 1).trim();
            }
        });
    } catch (e) { }
}

const SUPABASE_URL = envVars['VITE_SUPABASE_URL'];
const SUPABASE_KEY = envVars['SUPABASE_SERVICE_ROLE_KEY'];

if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error('Missing Supabase credentials.');
    process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const POST_ID = process.argv[2];          // required: post UUID
const IMAGE_PATH = process.argv[3];       // required: path to image file

if (!POST_ID || !IMAGE_PATH) {
    console.error('Usage: bun scripts/patch-cover-image.ts <post-uuid> <image-path>');
    process.exit(1);
}

const absImagePath = path.resolve(IMAGE_PATH);
if (!fs.existsSync(absImagePath)) {
    console.error('Image not found:', absImagePath);
    process.exit(1);
}

async function main() {
    // 1. Upload image
    const filename = path.basename(absImagePath, path.extname(absImagePath)) + '_' + Date.now() + '.png';
    const imageBuffer = fs.readFileSync(absImagePath);
    console.log(`Uploading ${filename} (${imageBuffer.length} bytes)...`);

    const { data: uploadData, error: uploadError } = await supabase.storage
        .from('blog-images')
        .upload(filename, imageBuffer, { contentType: 'image/png', upsert: true });

    if (uploadError) {
        console.error('Upload failed:', JSON.stringify(uploadError, null, 2));
        process.exit(1);
    }
    console.log('Uploaded to:', uploadData.path);

    // 2. Get public URL
    const { data: urlData } = supabase.storage.from('blog-images').getPublicUrl(filename);
    const publicUrl = urlData.publicUrl;
    console.log('Public URL:', publicUrl);

    // 3. Patch blog post
    const { error: updateError } = await supabase
        .from('blog_posts')
        .update({ featured_image: publicUrl })
        .eq('id', POST_ID);

    if (updateError) {
        console.error('Update failed:', JSON.stringify(updateError, null, 2));
        process.exit(1);
    }

    // 4. Verify
    const { data: verify } = await supabase.from('blog_posts')
        .select('id, title, featured_image')
        .eq('id', POST_ID)
        .single();

    console.log('');
    console.log('=== RESULT ===');
    console.log('Post ID    :', verify.id);
    console.log('Title      :', verify.title);
    console.log('Cover URL  :', verify.featured_image);
    console.log('');
    console.log('Done! ✅ Refresh CMS to see the updated cover image.');
}

main().catch(err => { console.error(err); process.exit(1); });
