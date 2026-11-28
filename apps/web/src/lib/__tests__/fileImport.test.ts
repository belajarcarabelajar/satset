import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { processFile } from '../fileImport';

const SIXTY_MB = 60 * 1024 * 1024;

async function zipFile(entries: Record<string, string | Uint8Array>, name: string): Promise<File> {
  const zip = new JSZip();
  for (const [path, data] of Object.entries(entries)) {
    zip.file(path, data);
  }
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  return new File([bytes], name);
}

describe('processFile zip based imports', () => {
  it('rejects a .pptx whose entries expand past the uncompressed limit', async () => {
    const file = await zipFile(
      {
        'ppt/slides/slide1.xml': '<a:t>hello</a:t>',
        'ppt/media/bomb.bin': new Uint8Array(SIXTY_MB),
      },
      'bomb.pptx',
    );
    expect(file.size).toBeLessThan(10 * 1024 * 1024);
    await expect(processFile(file)).rejects.toThrow(/too large when uncompressed/i);
  }, 30000);

  it('rejects a .xlsx whose entries expand past the uncompressed limit', async () => {
    const file = await zipFile(
      {
        'xl/sharedStrings.xml': '<t>hi</t>',
        'xl/worksheets/sheet1.xml': '<row><c t="s"><v>0</v></c></row>',
        'xl/media/bomb.bin': new Uint8Array(SIXTY_MB),
      },
      'bomb.xlsx',
    );
    await expect(processFile(file)).rejects.toThrow(/too large when uncompressed/i);
  }, 30000);

  it('still imports a small .pptx', async () => {
    const file = await zipFile({ 'ppt/slides/slide1.xml': '<a:t>hello slide</a:t>' }, 'ok.pptx');
    await expect(processFile(file)).resolves.toEqual({ content: 'hello slide', filename: 'ok.pptx' });
  });
});
